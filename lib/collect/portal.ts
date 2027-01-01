import 'server-only';
import Anthropic from '@anthropic-ai/sdk';
import { q } from '../db';
import { addDays, todayJST } from '../dates';
import { PREFECTURES } from '../prefectures';
import { fetchHtml, fetchText, whyNotFetched } from './web';
import { collectModel, extractorReady } from './extract';
import { addLog, addSpend, costYen, discoverSettings, METRO, monthSpend, queuePage, searchOfficialPages } from './discover';
import { sameName } from './police';
import { sweepReserveYen } from './sweep';
import { yearEndWindow } from '../priority';
import { getSetting, setSetting } from './run';
import { notTarget } from './publish';
import { isLongRun } from '../priority';

/**
 * まとめサイト（JAPAN 47 GO・日本観光振興協会）を「どんな大きなイベントがあるか」の下調べ名簿として使う（運営者の判断・2026-11）。
 * - 使うのは「イベント名・日付・場所・種類・公式サイトのURL」という事実だけ。まとめサイトの文章・写真はイベナウに一切のせない
 *   （規約：コンテンツの無断転用・転載はお断り）。中身は各イベントの公式サイトから読む（今までの仕組み）。
 * - robots.txt を守り、1.5秒に1回まで・1日1回の巡回にして相手のサイトに負担をかけない。止めてほしいと言われたらすぐやめる。
 * 流れ（0円の作業が中心）：
 *   ① サイトマップ（74ページ・約7,400件）を1日1回見て、新しい・更新されたイベントだけ印をつける
 *   ② その詳細ページを少しずつ読み、名前・日付・場所・種類・公式サイトのURLを取る
 *   ③ 開催90日以内・名前で小さい行事を除いたものを、AIで50件ずつ「大・中・小」に分ける（1回 約0.5円）
 *   ④ 大・中は公式サイトの読み取りの列（sweep_queue）へ。警察の交通規制のお知らせに載っているものは最優先
 */
const BASE = 'https://www.japan47go.travel';
const INDEX = `${BASE}/server-sitemap-index.xml`;
// 2026-12 に60日から90日へ（運営者の依頼：早めに載せて、開催前に Google に登録されているように）。60日より先は、お金のかかる名前からの検索は大型だけ
const WINDOW_DAYS = 90;
const NEAR_SEARCH_DAYS = 60;
const SITEMAP_PER_CALL = 8;  // 1回の呼び出しで読むサイトマップのページ数
const DETAIL_PER_CALL = 12;  // 1回の呼び出しで読む詳細ページの数（1.5秒に1回）
const SIZE_BATCH = 50;       // AIで大きさを判定する件数（1回）
const SEARCH_PER_DAY = 50;   // 公式サイトのURLが無い「大」・警察のお知らせのものを、名前から AI の Web 検索で探す1日の上限（1件 約5円＝1日 約250円まで・止まっていた分を早く取り戻すため 2026-12 に20から上げた）

const decode = (s: string) => s.replace(/&amp;/g, '&');

/** ① サイトマップ：1日1回、全ページを少しずつ読む（新しい・更新されたイベントに印） */
async function sitemapStep(): Promise<string> {
  const today = todayJST();
  if ((await getSetting('portal_sitemap_day', '')) === today) return '';
  let pages = JSON.parse(await getSetting('portal_sitemap_pages', '[]')) as string[];
  let cursor = Number(await getSetting('portal_sitemap_cursor', '0')) || 0;
  if (!pages.length || cursor === 0) {
    const idx = await fetchText(INDEX);
    if (!idx) return `まとめサイトの一覧を読めませんでした：${await whyNotFetched(INDEX).catch(() => '理由不明')}`;
    pages = [...idx.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => decode(m[1])).filter((u) => /contentType=event/.test(u) && /lang=ja/.test(u));
    await setSetting('portal_sitemap_pages', JSON.stringify(pages));
    cursor = 0;
  }
  let marked = 0;
  for (const u of pages.slice(cursor, cursor + SITEMAP_PER_CALL)) {
    const xml = await fetchText(u).catch(() => null);
    if (!xml) continue;
    for (const m of xml.matchAll(/<url>\s*<loc>([^<]+)<\/loc>(?:\s*<lastmod>([^<]+)<\/lastmod>)?/g)) {
      const slug = decode(m[1]).match(/\/ja\/detail\/([0-9a-f-]+)/)?.[1];
      if (!slug) continue;
      const lastmod = m[2] ?? '';
      const r = await q(`INSERT INTO portal_events (slug, lastmod, status, updated_at) VALUES ($1, $2, 'new', $3)
        ON CONFLICT (slug) DO UPDATE SET lastmod = $2, status = 'new', updated_at = $3
          WHERE portal_events.lastmod <> $2 AND portal_events.status <> 'queued'
        RETURNING slug`, [slug, lastmod, Date.now()]);
      marked += r.length;
    }
  }
  cursor += SITEMAP_PER_CALL;
  if (cursor >= pages.length) { await setSetting('portal_sitemap_day', today); cursor = 0; }
  await setSetting('portal_sitemap_cursor', String(cursor));
  return `まとめサイトの一覧：${Math.min(cursor || pages.length, pages.length)}/${pages.length}ページ・新しい／更新 ${marked}件`;
}

type Article = { name?: string; prefecture?: { label?: string }; city?: { label?: string }; startDate?: string; endDate?: string;
  categoryTag?: { text1?: string; text2?: string }; url?: string };

/** 波かっこの対応を見て、start の位置から始まる JSON のかたまりを取り出す */
function balanced(src: string, start: number): string | null {
  let depth = 0, inStr = false;
  for (let i = start; i < src.length; i++) {
    const c = src[i];
    if (inStr) { if (c === '\\') i++; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return src.slice(start, i + 1);
  }
  return null;
}

/**
 * 詳細ページから記事の情報を取り出す（2026-12：ページの作りが変わっても読めるように3通り）。
 * ① __NEXT_DATA__（前の作り） ② 新しい Next.js の埋め込みデータ（self.__next_f）の "article" ③ 検索エンジン向けのイベント情報（JSON-LD の Event）
 */
export function extractArticle(html: string): Article | null {
  const nd = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/)?.[1];
  if (nd) { try { const a = JSON.parse(nd).props?.pageProps?.article as Article; if (a?.name) return a; } catch { /* 次へ */ } }
  // ② self.__next_f.push([1,"…"]) の文字列をつないで "article":{…} を探す
  const chunks = [...html.matchAll(/self\.__next_f\.push\(\[\d+,\s*("(?:[^"\\]|\\.)*")\]\)/g)].map((m) => { try { return JSON.parse(m[1]) as string; } catch { return ''; } });
  const flight = chunks.join('');
  for (const src of [flight, html]) {
    let at = src.indexOf('"article":{');
    while (at >= 0) {
      const obj = balanced(src, at + '"article":'.length);
      if (obj) { try { const a = JSON.parse(obj) as Article; if (a?.name && (a.startDate || a.prefecture)) return a; } catch { /* 次へ */ } }
      at = src.indexOf('"article":{', at + 1);
    }
  }
  // ③ JSON-LD の Event（公式サイトのURLは分からないので空のまま）
  for (const m of html.matchAll(/<script[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
    try {
      const j = JSON.parse(m[1]);
      const list = (Array.isArray(j) ? j : j['@graph'] ?? [j]) as Record<string, unknown>[];
      const ev = list.find((x) => /Event$/.test(String(x?.['@type'] ?? '')));
      if (!ev?.name) continue;
      const addr = ((ev.location as Record<string, unknown>)?.address ?? {}) as Record<string, string>;
      return { name: String(ev.name), startDate: String(ev.startDate ?? ''), endDate: String(ev.endDate ?? ''),
        prefecture: { label: addr.addressRegion ?? '' }, city: { label: addr.addressLocality ?? '' } };
    } catch { /* 次へ */ }
  }
  return null;
}

const NOT_OFFICIAL = /japan47go\.travel|google\.|goo\.gl|facebook\.com|instagram\.com|twitter\.com|x\.com|youtube\.com|line\.me|tiktok\.com|\.(?:jpe?g|png|gif|webp|svg|pdf)(?:\?|$)/i;

/** 記事の中の URL（キーの名前が変わっても拾う）・ページの「公式サイト」などのリンクから、公式サイトの URL を探す（2026-12） */
export function findOfficialUrl(a: Article, html: string): string {
  const ok = (u: unknown): u is string => typeof u === 'string' && /^https?:\/\//.test(u) && !NOT_OFFICIAL.test(u);
  if (ok(a.url)) return a.url;
  const found: string[] = [];
  const walk = (v: unknown, depth: number) => {
    if (depth > 4 || found.length) return;
    if (ok(v)) { found.push(v); return; }
    if (v && typeof v === 'object') for (const x of Object.values(v)) walk(x, depth + 1);
  };
  walk(a, 0);
  if (found[0]) return found[0];
  for (const m of html.matchAll(/<a\b[^>]*href="(https?:\/\/[^"]+)"[^>]*>([\s\S]{0,200}?)<\/a>/g)) {
    const text = m[2].replace(/<[^>]+>/g, '');
    if (/公式|ホームページ|HP|関連(?:URL|リンク|サイト)|詳しくは|詳細/.test(text) && ok(m[1].replace(/&amp;/g, '&'))) return m[1].replace(/&amp;/g, '&');
  }
  return '';
}

/** ② 詳細ページ：名前・日付・場所・種類・公式サイトのURLだけを取る */
async function detailStep(): Promise<string> {
  const today = todayJST(), until = addDays(today, WINDOW_DAYS);
  const rows = await q<{ slug: string }>(`SELECT slug FROM portal_events WHERE status = 'new' ORDER BY updated_at LIMIT $1`, [DETAIL_PER_CALL]);
  let ok = 0, later = 0, skip = 0, nodata = 0, nohtml = 0, nourl = 0;
  for (const r of rows) {
    const html = await fetchHtml(`${BASE}/ja/detail/${r.slug}`).catch(() => null);
    const a = html ? extractArticle(html) : null;
    // 読めなかったものは「対象外」にしない（2026-12：ページの作りが変わったとき、全部が黙って捨てられていた）
    if (!a?.name) { await q("UPDATE portal_events SET status = 'nodata', updated_at = $1 WHERE slug = $2", [Date.now(), r.slug]); if (html) nodata++; else nohtml++; continue; }
    const pref = a.prefecture?.label ?? '';
    const start = (a.startDate ?? '').slice(0, 10), end = (a.endDate ?? a.startDate ?? '').slice(0, 10);
    const official = findOfficialUrl(a, html ?? '');
    if (!official) nourl++;
    let status = 'fetched';
    if (notTarget(a.name) || !PREFECTURES.includes(pref) || isLongRun(start, end)) status = 'skip'; // 期間の長いもの（31日超）は読みに行かない（運営者の判断 2026-12）
    else if (!start || end < today || start > until) status = 'later'; // まだ先・終わった・日付不明（日付が近づいたら③の対象へ）
    await q(`UPDATE portal_events SET name = $1, pref = $2, city = $3, start_date = $4, end_date = $5, category = $6, official_url = $7, status = $8, updated_at = $9 WHERE slug = $10`,
      [a.name.slice(0, 120), pref, (a.city?.label ?? '').slice(0, 40), start, end, [a.categoryTag?.text1, a.categoryTag?.text2].filter(Boolean).join('／').slice(0, 60), official, status, Date.now(), r.slug]);
    if (status === 'fetched') ok++; else if (status === 'later') later++; else skip++;
  }
  // 日付が近づいてきた「まだ先」を判定の対象へ（読み直しはしない＝0円）
  await q(`UPDATE portal_events SET status = 'fetched' WHERE status = 'later' AND start_date <> '' AND start_date <= $1 AND end_date >= $2`, [until, today]);
  const bad = nodata || nohtml ? `・⚠️読めない ${nodata + nohtml}（${nohtml ? `ページを取れない ${nohtml}` : ''}${nohtml && nodata ? '・' : ''}${nodata ? `ページの形が変わった ${nodata}` : ''}）` : '';
  return rows.length ? `詳細 ${rows.length}件（対象 ${ok}・まだ先 ${later}・対象外 ${skip}${bad}${nourl ? `・公式サイトのURLなし ${nourl}` : ''}）` : '';
}

let client: Anthropic | null = null;
const SIZE_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['items'],
  properties: { items: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['i', 'size'],
    properties: { i: { type: 'integer' }, size: { type: 'string', enum: ['大', '中', '小'] } } } } },
};

/** ③ 大きさの判定：名前・場所・種類から、AIに50件ずつ「大・中・小」を付けてもらう（1回 約0.5円） */
async function sizeStep(): Promise<string> {
  if (!extractorReady()) return '';
  const { budgetYen } = await discoverSettings();
  if ((await monthSpend()) + 2 > budgetYen) return '';
  const rows = await q<{ slug: string; name: string; pref: string; city: string; category: string; start_date: string }>(
    `SELECT slug, name, pref, city, category, start_date FROM portal_events WHERE status = 'fetched' ORDER BY start_date LIMIT $1`, [SIZE_BATCH]);
  if (!rows.length) return '';
  client ??= new Anthropic();
  const list = rows.map((r, i) => `${i}\t${r.name}\t${r.pref}${r.city}\t${r.category}`).join('\n');
  const res = await client.beta.messages.create({
    model: collectModel(), max_tokens: 2000,
    system: [{ type: 'text', cache_control: { type: 'ephemeral' }, text: `日本のイベントの一覧を見て、来場者の多さで「大・中・小」に分けてください。
- 大：全国・地方で有名、来場者が数万人以上（有名な花火大会・祭り・初詣の大きな寺社・大規模なイルミネーションなど）
- 中：県内で有名、来場者が1万人前後
- 小：地域の小さな催し・講座・展示・体験・市場など、駐車場やトイレが混むほど人が集まらないもの
分からないものは「小」。番号（i）ごとに答える。` }],
    messages: [{ role: 'user', content: `番号\tイベント名\t場所\t種類\n${list}` }],
    output_config: { effort: 'low', format: { type: 'json_schema', schema: SIZE_SCHEMA as unknown as Record<string, unknown> } },
  } as Anthropic.Beta.Messages.MessageCreateParamsNonStreaming);
  const input = res.usage.input_tokens + (res.usage.cache_read_input_tokens ?? 0) + (res.usage.cache_creation_input_tokens ?? 0);
  await addSpend(costYen({ searches: 0, input, output: res.usage.output_tokens }));
  const got = JSON.parse(res.content.map((b) => (b.type === 'text' ? b.text : '')).join('')) as { items?: { i: number; size: string }[] };
  const sizes = new Map((got.items ?? []).map((x) => [x.i, x.size]));
  let big = 0, mid = 0;
  for (const [i, r] of rows.entries()) {
    const size = sizes.get(i) ?? '小';
    await q(`UPDATE portal_events SET size = $1, status = $2, updated_at = $3 WHERE slug = $4`, [size, size === '小' ? 'skip' : 'sized', Date.now(), r.slug]);
    if (size === '大') big++; else if (size === '中') mid++;
  }
  return `大きさの判定 ${rows.length}件（大 ${big}・中 ${mid}）`;
}

/** ④ 大だけを公式サイトの読み取りの列へ（祭り・イベントは大型のみ＝運営者の判断 2027-01-01・v28.9。「中」は名簿に残すだけで、警察の交通規制に載ったら読む。警察の交通規制に載っているもの → 大 → 中 の順、同じなら大都市圏・開催が近い順） */
async function queueStep(): Promise<string> {
  await q("UPDATE portal_events SET status = 'mid' WHERE status = 'sized' AND size <> '大' AND police = 0");
  const rows = await q<{ slug: string; official_url: string; pref: string; size: string; police: number; name: string; start_date: string; end_date: string }>(
    `SELECT slug, official_url, pref, size, police, name, start_date, end_date FROM portal_events WHERE (status = 'sized' OR (status = 'mid' AND police = 1)) AND official_url <> ''
     ORDER BY police DESC, (size = '大') DESC, (NULLIF(end_date, '')::date - NULLIF(start_date, '')::date >= 2) ASC, start_date LIMIT 30`);
  let n = 0;
  const far = addDays(todayJST(), NEAR_SEARCH_DAYS);
  for (const r of rows) {
    // 期間が3日以上（終了−開始が2日以上）のものは、大型（大・警察の交通規制）以外は後回し（運営者の判断・2026-12）
    const multiDay = !!r.start_date && !!r.end_date && (Date.parse(r.end_date) - Date.parse(r.start_date)) / 86400_000 >= 2;
    const later = multiDay && !r.police && r.size !== '大' ? 200 : 0;
    const rank = (r.police ? -100 : 0) + (r.size === '大' ? 0 : 100) + later + (METRO.includes(r.pref) ? 0 : 10) + (r.start_date > far && r.size !== '大' && !r.police ? 50 : 0); // 60日より先の「中」は近いもののあと
    const ins = await q(`INSERT INTO sweep_queue (url, pref, theme, status, found_at, rank) VALUES ($1, $2, $3, 'new', $4, $5)
      ON CONFLICT (url) DO UPDATE SET rank = LEAST(sweep_queue.rank, $5) RETURNING url`, [r.official_url, r.pref, `まとめサイト：${r.name}`.slice(0, 80), Date.now(), rank]);
    await q("UPDATE portal_events SET status = 'queued', updated_at = $1 WHERE slug = $2", [Date.now(), r.slug]);
    n += ins.length;
  }
  // 公式サイトのURLが無い大・中は、読み取れないので待たせない（名簿には残る＝警察の照合には使う）
  const nu = await q("UPDATE portal_events SET status = 'nourl' WHERE status = 'sized' AND official_url = '' RETURNING slug");
  return [n ? `公式サイトの読み取りへ ${n}件` : '', nu.length ? `公式サイトのURLが無い ${nu.length}件（名前から検索へ）` : ''].filter(Boolean).join('・');
}

/**
 * ⑤ 公式サイトのURLが名簿に無い大・中（2026-12：まとめサイトの詳細ページから公式サイトのリンクが無くなった）を、
 * 名前・県・市町村を指定して AI の Web 検索で探し、見つけた公式ページを「AI整理待ち」へ（1回1件・約5円・1日20件まで・月の上限の内側）。
 * 大 → 警察 → 開催が近い順。期間が3日以上で大型でないもの・すでに掲載中のものは探さない。
 */
export async function searchNoUrlStep(): Promise<string> {
  if (!extractorReady()) return '';
  const today = todayJST();
  const day = await getSetting('portal_search_day', '');
  const count = day === today ? Number(await getSetting('portal_search_count', '0')) || 0 : 0;
  if (count >= SEARCH_PER_DAY) return '';
  const { budgetYen } = await discoverSettings();
  // まとめ探しの結果を先に取り込む（同じイベントを名前で検索してお金を二重に使わないため・2026-12）
  if (await getSetting('sweep_batch', '')) return '名前からの公式サイトの検索は、まとめ探しの結果が届くまで待っています';
  const sweepLeft = (await q<{ n: number }>("SELECT COUNT(*)::int AS n FROM sweep_queue WHERE status = 'new' AND theme NOT LIKE 'まとめサイト%'"))[0]?.n ?? 0;
  if (sweepLeft > 0) return `名前からの公式サイトの検索は、まとめ探しで見つけたページ（残り ${sweepLeft}件）を読み終えるまで待っています`;
  const reserve = await sweepReserveYen(); // 16日のまとめ探しの分は残す
  if ((await monthSpend()) + 8 > budgetYen) return '';
  if ((await monthSpend()) + 8 + reserve > budgetYen) return `名前からの公式サイトの検索は休み中：16日のまとめ探しの分（約${Math.round(reserve)}円）を残すため（月の上限金額を上げると再開）`;
  const [ny1, ny2] = yearEndWindow(today);
  const rows = await q<{ slug: string; name: string; pref: string; city: string; size: string; police: number; start_date: string; end_date: string }>(
    `SELECT slug, name, pref, city, size, police, start_date, end_date FROM portal_events
      WHERE start_date <> '' AND start_date <= $2 AND end_date >= $1
        AND (size = '大' OR police = 1) -- お金のかかる名前からの検索は大型だけ（運営者の判断 2026-12：混まないものにお金を使わない）
        AND (status = 'nourl' OR (status = 'mid' AND official_url = '')
          -- 「大」・警察のお知らせに載っているもので、探しても掲載に至らなかったものは、開催3週間前から1週間おきに3回まで探し直す（2026-12）
          OR (status = 'searched' AND (size = '大' OR police = 1) AND tries < 3 AND updated_at < $5 AND start_date <= $6))
      ORDER BY (status = 'nourl') DESC, (start_date <= $4 AND end_date >= $3) DESC, (size = '大') DESC, police DESC, start_date LIMIT 20`,
    [today, addDays(today, WINDOW_DAYS), ny1, ny2, Date.now() - 6 * 86400_000, addDays(today, 21)]);
  for (const r of rows) {
    const multiDay = (Date.parse(r.end_date) - Date.parse(r.start_date)) / 86400_000 >= 2;
    const listed = (await q<{ name: string }>(`SELECT name FROM events WHERE prefecture = $1 AND end_date >= $2`, [r.pref, today])).some((e) => sameName(e.name, r.name));
    if (notTarget(r.name) || listed || (multiDay && r.size !== '大' && !r.police)) {
      await q("UPDATE portal_events SET status = $1, updated_at = $2 WHERE slug = $3", [listed ? 'listed' : 'skip', Date.now(), r.slug]);
      continue;
    }
    await q("UPDATE portal_events SET status = 'searched', tries = tries + 1, updated_at = $1 WHERE slug = $2", [Date.now(), r.slug]); // 失敗しても続けて同じものを繰り返さない
    await setSetting('portal_search_day', today);
    await setSetting('portal_search_count', String(count + 1));
    const { urls, usage } = await searchOfficialPages({ pref: r.pref, theme: `${r.name}${r.city ? `（${r.city}）` : ''}`, from: today, to: r.end_date || r.start_date, max: 2 });
    await addSpend(costYen(usage));
    let queued = 0;
    for (const url of urls.slice(0, 3)) if ((await queuePage(url, r.size === '大' || !!r.police).catch(() => 'blocked')) === 'queued') queued++;
    const m = `名簿の「${r.name}」（${r.pref}・${r.size}）の公式サイトを検索：${urls.length}件を発見 → ${queued}件をAI整理待ちへ・約${Math.round(costYen(usage))}円`;
    await addLog(m);
    return m;
  }
  return '';
}

/** 定期実行の1回分（tick から）：①→②→③→④ を時間の許す範囲で */
export async function portalStep(): Promise<{ done: boolean; message: string }> {
  if ((await getSetting('portal_enabled', '1')) !== '1') return { done: true, message: 'まとめサイトの下調べはOFF' };
  const started = Date.now();
  const msgs: string[] = [];
  try { const m = await sitemapStep(); if (m) msgs.push(m); } catch (e) { msgs.push(`一覧：${e instanceof Error ? e.message : e}`); }
  if (Date.now() - started < 20_000) { try { const m = await detailStep(); if (m) msgs.push(m); } catch (e) { msgs.push(`詳細：${e instanceof Error ? e.message : e}`); } }
  if (Date.now() - started < 40_000) { try { const m = await sizeStep(); if (m) msgs.push(m); } catch (e) { msgs.push(`判定：${e instanceof Error ? e.message : e}`); } }
  try { const m = await queueStep(); if (m) msgs.push(m); } catch (e) { msgs.push(`列：${e instanceof Error ? e.message : e}`); }
  if (Date.now() - started < 40_000) { try { const m = await searchNoUrlStep(); if (m) msgs.push(m); } catch (e) { msgs.push(`公式サイトの検索：${e instanceof Error ? e.message : e}`); } }
  const message = msgs.join(' ／ ');
  if (/読み取りへ|大きさの判定|URLが無い|公式サイトを検索/.test(message)) await addLog(`まとめサイト：${message}`);
  return { done: !msgs.length, message };
}

/** 管理画面・点検用の件数 */
export async function portalStats() {
  const rows = await q<{ status: string; n: number }>('SELECT status, COUNT(*)::int AS n FROM portal_events GROUP BY status');
  const big = await q<{ size: string; n: number }>("SELECT size, COUNT(*)::int AS n FROM portal_events WHERE size <> '' GROUP BY size");
  return { status: Object.fromEntries(rows.map((r) => [r.status, r.n])), size: Object.fromEntries(big.map((r) => [r.size, r.n])) };
}
