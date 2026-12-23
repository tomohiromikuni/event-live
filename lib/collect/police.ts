import 'server-only';
import Anthropic from '@anthropic-ai/sdk';
import { createHash } from 'node:crypto';
import { one, q } from '../db';
import { addDays, todayJST } from '../dates';
import { PREFECTURES } from '../prefectures';
import { fetchPage } from './web';
import { collectModel, extractorReady } from './extract';
import { addLog, addSpend, BLOCKED_DOMAINS, costYen, discoverSettings, monthSpend, parseUrls, queuePage, searchOfficialPages } from './discover';
import { notTarget } from './publish';
import { sweepReserveYen } from './sweep';

/**
 * 都道府県警察の「交通規制のお知らせ」との照合（運営者の判断・2026-11：精度を上げる）。
 * 交通規制が出るのは、駐車場・トイレが混むほど大きなイベント。警察のページに載っているイベントは「大きい」と確定し、
 * まとめサイトの名簿・掲載中のイベントと照らし合わせて最優先にする。交通規制の内容は、イベントの「交通規制」の欄が空なら入れる（公式の案内）。
 * - ページの場所（47都道府県）は、最初の1回だけ AI の Web 検索で探す（1県 約5円・計 約240円）。
 * - そのあとは1日1回見に行き（0円）、内容が変わったときだけ AI で読む（約1円）。robots.txt を守る。
 */
const RECHECK_MS = 22 * 3600_000;
let client: Anthropic | null = null;

/** 名前の比べ方：年・回数・かっこ・空白を外して比べる */
export function normName(s: string) {
  return s.normalize('NFKC').replace(/[（(【\[「『][^）)】\]」』]*[）)】\]」』]/g, '').replace(/第?\d+回/g, '')
    .replace(/(19|20)\d{2}(年度?)?/g, '').replace(/令和\d+年度?/g, '').replace(/[\s・\-ー_.,、。!！?？~〜]/g, '').toLowerCase();
}
/** 同じイベントらしいか（どちらかがもう一方を含む、または2文字ずつの一致が6割以上） */
export function sameName(a: string, b: string): boolean {
  // かっこの中も残した比べ方でも試す（「明治神宮 初詣」と「初詣（明治神宮）」など）
  const loose = (s: string) => normName(s.replace(/[（(【\[「『）)】\]」』]/g, ' '));
  if (loose(a) !== normName(a) || loose(b) !== normName(b)) { if (sameCore(loose(a), loose(b))) return true; }
  return sameCore(normName(a), normName(b));
}
function sameCore(x: string, y: string) {
  if (x.length < 3 || y.length < 3) return false;
  if (x.includes(y) || y.includes(x)) return true;
  const grams = (s: string) => new Set([...Array(s.length - 1)].map((_, i) => s.slice(i, i + 2)));
  const gx = grams(x), gy = grams(y);
  let hit = 0; for (const g of gx) if (gy.has(g)) hit++;
  return (2 * hit) / (gx.size + gy.size) >= 0.6;
}
const overlap = (s1: string, e1: string, s2: string, e2: string) => !s1 || !s2 || (s1 <= (e2 || s2) && s2 <= (e1 || s1));

/** ① 警察の交通規制のページを探す（まだの県を1つずつ） */
async function findStep(): Promise<string> {
  if (!extractorReady()) return '';
  const known = new Set((await q<{ pref: string }>('SELECT pref FROM police_pages')).map((r) => r.pref));
  const pref = PREFECTURES.find((p) => !known.has(p));
  if (!pref) return '';
  const { budgetYen } = await discoverSettings();
  if ((await monthSpend()) + 8 > budgetYen) return '';
  await q('INSERT INTO police_pages (pref, found_at) VALUES ($1, $2) ON CONFLICT (pref) DO NOTHING', [pref, Date.now()]);
  client ??= new Anthropic();
  const res = await client.messages.create({
    model: collectModel(), max_tokens: 800,
    tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 2, blocked_domains: BLOCKED_DOMAINS, user_location: { type: 'approximate', country: 'JP', timezone: 'Asia/Tokyo' } } as never],
    messages: [{ role: 'user', content: `${pref}警察（県警・府警・道警・警視庁）の公式サイトで、花火大会・祭り・マラソン・初詣などの「イベントに伴う交通規制のお知らせ」が一覧になっているページを探してください。
警察の公式サイト（${pref}警察・警視庁のドメイン）だけ。ニュース・まとめサイトは使わない。見つからなければ「なし」とだけ答える。
最後に、いちばん合うページの URL を1つだけ書いてください。` }],
  } as Anthropic.MessageCreateParamsNonStreaming);
  const searches = (res.usage as { server_tool_use?: { web_search_requests?: number } }).server_tool_use?.web_search_requests ?? 0;
  await addSpend(costYen({ searches, input: res.usage.input_tokens, output: res.usage.output_tokens }));
  // 警察の公式サイトらしいもの（police・keishicho を含むドメイン、または県の lg.jp・pref ドメイン）だけ
  const url = parseUrls(res.content).find((u) => /police|keishicho|kenkei|\.lg\.jp|pref\./i.test(new URL(u).hostname)) ?? '';
  await q('UPDATE police_pages SET url = $1 WHERE pref = $2', [url, pref]);
  return url ? `${pref}の警察の交通規制のページを見つけました` : `${pref}の警察の交通規制のページは見つかりませんでした`;
}

const SCHEMA = {
  type: 'object', additionalProperties: false, required: ['items'],
  properties: { items: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['name', 'start_date', 'end_date', 'place', 'traffic'],
    properties: { name: { type: 'string' }, start_date: { type: 'string' }, end_date: { type: 'string' }, place: { type: 'string' }, traffic: { type: 'string' } } } } },
};

/** ② 1日1回見に行き、変わっていれば AI で「イベント名・日付・場所・交通規制の要点」を読む → 名簿・掲載中のイベントと照らし合わせる */
async function checkStep(): Promise<string> {
  const row = await one<{ pref: string; url: string; hash: string }>(`SELECT pref, url, hash FROM police_pages WHERE url <> '' AND checked_at < $1 ORDER BY checked_at LIMIT 1`, [Date.now() - RECHECK_MS]);
  if (!row) return '';
  await q('UPDATE police_pages SET checked_at = $1 WHERE pref = $2', [Date.now(), row.pref]);
  const page = await fetchPage(row.url).catch(() => null);
  if (!page) return `${row.pref}：警察のページを読めませんでした（robots.txt で禁止、または取得の失敗）`;
  const hash = createHash('sha256').update(page.text).digest('hex').slice(0, 32);
  if (hash === row.hash) return '';
  if (!extractorReady()) return '';
  const { budgetYen } = await discoverSettings();
  if ((await monthSpend()) + 3 > budgetYen) return '';
  const today = todayJST();
  client ??= new Anthropic();
  const res = await client.beta.messages.create({
    model: collectModel(), max_tokens: 3000,
    system: [{ type: 'text', cache_control: { type: 'ephemeral' }, text: `警察の「交通規制のお知らせ」のページから、交通規制を伴うイベントを抜き出す係です。
- name：イベント名（ページに書かれたとおり）。start_date / end_date：YYYY-MM-DD（年が書かれていなければ ${today.slice(0, 4)} 年として、今日 ${today} より前なら翌年）。分からなければ空文字。
- place：場所（会場・地名）。traffic：交通規制の要点を80字以内（通行止めの道路・時間・駐車場の案内など、書かれていることだけ）。
- 工事・災害・選挙などイベント以外の規制は入れない。今日より前に終わったものは入れない。推測しない。無ければ items は空配列。` }],
    messages: [{ role: 'user', content: `${row.pref}警察のページ（${row.url}）：\n\n${page.text.slice(0, 18_000)}` }],
    output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA as unknown as Record<string, unknown> } },
  } as Anthropic.Beta.Messages.MessageCreateParamsNonStreaming);
  const input = res.usage.input_tokens + (res.usage.cache_read_input_tokens ?? 0) + (res.usage.cache_creation_input_tokens ?? 0);
  await addSpend(costYen({ searches: 0, input, output: res.usage.output_tokens }));
  await q('UPDATE police_pages SET hash = $1 WHERE pref = $2', [hash, row.pref]);
  if (res.stop_reason === 'refusal') return '';
  const got = JSON.parse(res.content.map((b) => (b.type === 'text' ? b.text : '')).join('')) as { items?: { name: string; start_date: string; end_date: string; place: string; traffic: string }[] };
  const items = (got.items ?? []).filter((x) => x.name?.trim() && (!x.end_date || x.end_date >= today) && (!x.start_date || x.start_date <= addDays(today, 120)));
  let matchedEvents = 0, matchedPortal = 0;
  for (const it of items) {
    const ins = await q<{ id: number }>(`INSERT INTO police_events (pref, name, start_date, end_date, place, traffic, url, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      ON CONFLICT (pref, name, start_date) DO UPDATE SET traffic = $6, place = $5, end_date = $4 RETURNING id`,
      [row.pref, it.name.slice(0, 120), it.start_date, it.end_date || it.start_date, it.place.slice(0, 80), it.traffic.slice(0, 160), row.url, Date.now()]);
    // 掲載中のイベントと照合：大きいと確定（police=1）。交通規制の欄が空なら、警察のお知らせの要点を入れる（公式の案内）
    const evs = await q<{ id: number; name: string; start_date: string; end_date: string; traffic_info: string }>(
      'SELECT id, name, start_date, end_date, traffic_info FROM events WHERE prefecture = $1 AND end_date >= $2', [row.pref, today]);
    const ev = evs.find((e) => sameName(e.name, it.name) && overlap(e.start_date, e.end_date, it.start_date, it.end_date));
    if (ev) {
      await q(`UPDATE events SET automap_at = CASE WHEN police = 0 THEN 0 ELSE automap_at END, police = 1, traffic_info = CASE WHEN traffic_info = '' AND $1 <> '' THEN $1 ELSE traffic_info END WHERE id = $2`,
        [it.traffic ? `（${row.pref}警察のお知らせ）${it.traffic}`.slice(0, 200) : '', ev.id]);
      await q('UPDATE police_events SET event_id = $1 WHERE id = $2', [ev.id, ins[0].id]);
      matchedEvents++;
    }
    // まとめサイトの名簿と照合：大きいと確定して最優先で公式サイトの読み取りへ
    const ps = await q<{ slug: string; name: string; start_date: string; end_date: string; status: string }>(
      `SELECT slug, name, start_date, end_date, status FROM portal_events WHERE pref = $1 AND (end_date = '' OR end_date >= $2)`, [row.pref, today]);
    const p = ps.find((x) => sameName(x.name, it.name) && overlap(x.start_date, x.end_date, it.start_date, it.end_date));
    if (p) {
      await q(`UPDATE portal_events SET police = 1, size = '大', status = CASE WHEN status IN ('fetched', 'later', 'skip', 'sized') THEN 'sized' ELSE status END, updated_at = $1 WHERE slug = $2`, [Date.now(), p.slug]);
      await q('UPDATE police_events SET portal_slug = $1 WHERE id = $2', [p.slug, ins[0].id]);
      matchedPortal++;
    }
  }
  const m = `${row.pref}警察：交通規制のあるイベント ${items.length}件（掲載中と一致 ${matchedEvents}・名簿と一致 ${matchedPortal}）`;
  await addLog(m);
  return m;
}

/** あとから掲載されたイベントとの照合（0円）：まだ一致していない警察のお知らせを、掲載中のイベントと照らし合わせ直す */
async function rematchStep(): Promise<number> {
  const today = todayJST();
  const rows = await q<{ id: number; pref: string; name: string; start_date: string; end_date: string; traffic: string }>(
    `SELECT id, pref, name, start_date, end_date, traffic FROM police_events WHERE event_id IS NULL AND (end_date = '' OR end_date >= $1) LIMIT 200`, [today]);
  let n = 0;
  const byPref = new Map<string, { id: number; name: string; start_date: string; end_date: string }[]>();
  for (const r of rows) {
    if (!byPref.has(r.pref)) byPref.set(r.pref, await q('SELECT id, name, start_date, end_date FROM events WHERE prefecture = $1 AND end_date >= $2', [r.pref, today]));
    const ev = byPref.get(r.pref)!.find((e) => sameName(e.name, r.name) && overlap(e.start_date, e.end_date, r.start_date, r.end_date));
    if (!ev) continue;
    await q(`UPDATE events SET automap_at = CASE WHEN police = 0 THEN 0 ELSE automap_at END, police = 1, traffic_info = CASE WHEN traffic_info = '' AND $1 <> '' THEN $1 ELSE traffic_info END WHERE id = $2`,
      [r.traffic ? `（${r.pref}警察のお知らせ）${r.traffic}`.slice(0, 200) : '', ev.id]);
    await q('UPDATE police_events SET event_id = $1 WHERE id = $2', [ev.id, r.id]);
    n++;
  }
  return n;
}

/**
 * ④ 警察のお知らせにだけ載っているイベントを掲載する（運営者の依頼 2026-12：交通規制が出るほどのイベントは積極的に載せる）。
 * 掲載中のイベントとも、まとめサイトの名簿（公式サイトの URL つき）とも一致しないものを1件ずつ、名前を指定して AI の Web 検索で公式サイトを探し、
 * ふだんの自動収集と同じ「AI整理待ち」へ入れる（robots.txt を守って取得 → AI で整理 → 自動公開。掲載後は rematchStep で police=1 になる）。
 * 開催90日以内（2026-12 に60日から）・開催が近い順・1件につき1回だけ（約5円・月の上限金額の内側）。名簿と一致したものも、3日たって掲載されていなければ探す。
 */
export async function policeSearchStep(): Promise<{ done: boolean; message: string }> {
  const m = await searchStep();
  return { done: !m, message: m };
}
async function searchStep(): Promise<string> {
  if (!extractorReady()) return '';
  const today = todayJST();
  const rows = await q<{ id: number; pref: string; name: string; start_date: string; end_date: string; place: string }>(
    `SELECT pe.id, pe.pref, pe.name, pe.start_date, pe.end_date, pe.place FROM police_events pe
      LEFT JOIN portal_events p ON p.slug = pe.portal_slug
      WHERE pe.event_id IS NULL AND pe.start_date <> '' AND pe.start_date <= $2 AND (pe.end_date = '' OR pe.end_date >= $1)
        AND (pe.searched_at = 0
          -- 見つからなかったもの・掲載に至らなかったものは、開催3週間前から1週間おきに3回まで探し直す（2026-12：1回で諦めると大きいイベントが入らないままだった）
          OR (pe.tries < 3 AND pe.searched_at < $3 - 6 * 86400000 AND pe.start_date <= $4))
        AND (pe.portal_slug = '' OR p.official_url IS NULL OR p.official_url = '' OR pe.created_at < $3)
      ORDER BY pe.searched_at = 0 DESC, pe.start_date LIMIT 20`, [today, addDays(today, 90), Date.now() - 3 * 86400_000, addDays(today, 21)]);
  const row = rows.find((r) => !notTarget(r.name));
  // 展示・式典・小さな行事などは探さない（印だけ付けて次へ）
  for (const r of rows) { if (r === row) break; await q('UPDATE police_events SET searched_at = $1 WHERE id = $2', [Date.now(), r.id]); }
  if (!row) return '';
  const { budgetYen } = await discoverSettings();
  if ((await monthSpend()) + 8 + (await sweepReserveYen()) > budgetYen) return ''; // 16日のまとめ探しの分は残す
  // すでに掲載している（同じ県・同じ名前）なら探さない
  const listed = (await q<{ id: number; name: string }>('SELECT id, name FROM events WHERE prefecture = $1 AND end_date >= $2', [row.pref, today])).find((e) => sameName(e.name, row.name));
  if (listed) { await q('UPDATE police_events SET event_id = $1, searched_at = $2 WHERE id = $3', [listed.id, Date.now(), row.id]); return ''; }
  await q('UPDATE police_events SET searched_at = $1, tries = tries + 1 WHERE id = $2', [Date.now(), row.id]); // 失敗しても続けて同じものを繰り返さない
  const { urls, usage } = await searchOfficialPages({ pref: row.pref, theme: `${row.name}${row.place ? `（${row.place}）` : ''}`, from: today, to: row.end_date || row.start_date, max: 2 });
  await addSpend(costYen(usage));
  let queued = 0;
  for (const url of urls.slice(0, 3)) if ((await queuePage(url, true)) === 'queued') queued++;
  const m = `警察のお知らせだけに載っていた「${row.name}」（${row.pref}）：公式ページ ${urls.length}件を発見 → ${queued}件をAI整理待ちへ・約${Math.round(costYen(usage))}円`;
  await addLog(m);
  return m;
}

/** 定期実行の1回分（tick から）：まだのページ探し → 見回り → あとから掲載されたイベントとの照合 */
export async function policeStep(): Promise<{ done: boolean; message: string }> {
  const msgs: string[] = [];
  try { const m = await findStep(); if (m) msgs.push(m); } catch (e) { msgs.push(`ページ探し：${e instanceof Error ? e.message : e}`); }
  try { const m = await checkStep(); if (m) msgs.push(m); } catch (e) { msgs.push(`見回り：${e instanceof Error ? e.message : e}`); }
  try { const n = await rematchStep(); if (n) msgs.push(`警察のお知らせと掲載中のイベントが ${n}件 一致`); } catch { /* 次の回に */ }
  return { done: !msgs.length, message: msgs.join(' ／ ') };
}

export async function policeStats() {
  const [p] = await q<{ total: number; found: number }>("SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE url <> '')::int AS found FROM police_pages");
  const [e] = await q<{ total: number; matched: number; portal: number; searched: number }>("SELECT COUNT(*)::int AS total, COUNT(event_id)::int AS matched, COUNT(*) FILTER (WHERE portal_slug <> '')::int AS portal, COUNT(*) FILTER (WHERE searched_at > 0)::int AS searched FROM police_events");
  return { pages: p, events: e };
}
