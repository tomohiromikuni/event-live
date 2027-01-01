import { q as db, type Q } from '../db';
import { addDays, todayJST } from '../dates';
import { VENUES, insertArenaEvent, type E } from '../addArenas2027';
import { fetchHtml } from './web';

/**
 * 大型ライブ・サッカー日本代表戦を最優先で載せる（運営者の依頼 2026-12-28「全国のドームや武道館など大型Liveはこれから最重要」「日本代表戦とかも」・v23.73）。
 * 会場・日本サッカー協会の公式カレンダーを1日1回見て、公演ごとにページを作る（0円・AIなし・robots.txt を守る）。
 * 日付・時刻は公式に書かれたものだけ。同じ会場・同じ日のページがすでにあれば作らない。日程・時刻が変わったら、ここで作ったページだけ直す。
 * 名古屋・福岡・札幌・アリーナなどは lib/addArenas2027.ts などで手で足している。会場を増やすときは SOURCES に1件足す。
 */
export type Day = { date: string; act: string; time: string; genre: 'music' | 'sports'; title?: string };
type Src = { v: keyof typeof VENUES; slug: string; short: string; pages: (today: string) => string[]; parse: (lines: string[], url: string) => Day[] };

/** 画面の文字だけを1行ずつ（コメント・スクリプトは外す） */
export const linesOf = (html: string) => html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/<[^>]+>/g, '\n')
  .replace(/&amp;/g, '&').replace(/&#0?39;|&rsquo;|&lsquo;/g, '’').replace(/&#0?38;/g, '&').replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').split('\n').map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
export const months = (today: string, n: number) => Array.from({ length: n }, (_, i) => { const m = Number(today.slice(5, 7)) - 1 + i, y = Number(today.slice(0, 4)) + Math.floor(m / 12); return [y, (m % 12) + 1] as const; });
export const p2 = (n: number | string) => String(n).padStart(2, '0');

/** 検索されやすい名前に（公演の題名だけでは、だれの公演か分かりにくいもの） */
const ALIAS: [RegExp, string][] = [[/AIMYON/i, 'あいみょん'], [/SUPER JUNIOR-D&E/i, 'SUPER JUNIOR-D&E'], [/刀剣乱舞.*真剣乱舞祭/, '真剣乱舞祭2026（ミュージカル『刀剣乱舞』）'], [/羽生結弦/, '羽生結弦 notte stellata'], [/Bruno Mars/i, 'ブルーノ・マーズ'], [/Inui Toko/i, '戌亥とこ'], [/Prema World Tour|Fujii Kaze/i, '藤井風'], [/まふまふ/, 'まふまふ'], [/FRUITS ZIPPER/, 'FRUITS ZIPPER'], [/HIRAIDAI/, '平井大'], [/Disney on CLASSIC/i, 'ディズニー・オン・クラシック'], [/Charlie Puth/i, 'チャーリー・プース'], [/Maroon 5/i, 'マルーン5'], [/BON JOVI/i, 'ボン・ジョヴィ'], [/SAKANAQUARIUM/i, 'サカナクション'], [/Hey! ?Say! ?JUMP/i, 'Hey! Say! JUMP'],
  [/ラブライブ[!！]フェス/, 'ラブライブ！フェス'], [/Da-iCE/, 'Da-iCE'], [/MAZZEL/, 'MAZZEL'], [/LAPOSTA/, 'LAPOSTA'], [/ライスボウル/, 'ライスボウル アメフト日本選手権'], [/WRESTLE KINGDOM/, '新日本プロレス WRESTLE KINGDOM'], [/井上尚弥/, '井上尚弥 世界タイトルマッチ']];
export function actName(title: string): string {
  const a = ALIAS.find(([re]) => re.test(title));
  if (a) return a[1];
  title = title.replace(/\s*presents.*$/i, '').replace(/\s*(?:ONE-?MAN|SPECIAL|Hall)\s+(?=LIVE|TOUR)/gi, ' ');
  const t = title.replace(/^20\d\d(?:-20\d\d)?\s+/, '').replace(/\s*(?:at|in) (?:TOKYO DOME|KYOCERA DOME(?: OSAKA)?)\s*$/i, '');
  return (t.split(/\s*(?:「|“|\d+(?:st|nd|rd|th)\b|20\d\d|\b(?:WORLD|DOME|LIVE|TOUR|ASIA|CONCERT|in TOKYO)\b)/i)[0].trim() || t).slice(0, 40);
}
const clock = (s: string) => s.replace(/\s/g, '');

const SOURCES: Src[] = [
  { v: 'tdome', slug: 'tokyo-dome', short: '東京ドーム', pages: (d) => months(d, 7).map(([y, m]) => `https://www.tokyo-dome.co.jp/dome/event?date=${y}-${p2(m)}`),
    parse: (ls, url) => {
      const [y, m] = url.slice(-7).split('-'), out: Day[] = [];
      const at = ls.findIndex((x) => /^東京ドームイベントのお知らせ/.test(x));
      for (let i = Math.max(0, at); i < ls.length; i++) {
        const d = /^(\d+)月(\d+)日（[^）]+）$/.exec(ls[i]);
        // 野球は毎日のようにあるので入れない
        if (!d || Number(d[1]) !== Number(m) || !/^(コンサート|イベント|スポーツ)$/.test(ls[i + 1] ?? '') || !ls[i + 2]) continue;
        const t = /^開/.test(ls[i + 3] ?? '') ? ls[i + 3] : '', o = /開場\s*(\d+:\d+)/.exec(t)?.[1], s = /開[演始]\s*(\d+:\d+)/.exec(t)?.[1];
        out.push({ date: `${y}-${p2(d[1])}-${p2(d[2])}`, act: actName(ls[i + 2]), genre: ls[i + 1] === 'スポーツ' ? 'sports' : 'music', time: [o && `${o}開場`, s && `${s}${ls[i + 1] === 'スポーツ' ? '開始' : '開演'}`].filter(Boolean).join('・') });
      }
      return out;
    } },
  // B：2.5次元の舞台・VTuber・声優・アイドル（運営者の判断 2026-12-28）。トーク・展示・朗読などは入れない
  { v: 'tdchall', slug: 'kanadevia-hall', short: 'Kanadevia Hall', pages: (d) => months(d, 7).map(([y, m]) => `https://www.tokyo-dome.co.jp/tdc-hall/event?date=${y}-${p2(m)}`),
    parse: (ls, url) => {
      const [y, m] = url.slice(-7).split('-'), out: Day[] = [];
      for (let i = 0; i < ls.length; i++) {
        const d = /^(\d+)月(\d+)日（[^）]+）$/.exec(ls[i]), kind = ls[i + 1] ?? '', title = ls[i + 2] ?? '';
        if (!d || Number(d[1]) !== Number(m) || !title || !(/^(コンサート|ミュージカル)$/.test(kind) || (kind === '舞台' && /^舞台|ステージ|STAGE/i.test(title)))) continue;
        const t: string[] = [];
        for (let j = i + 3; j < i + 7 && /^開[場演]/.test(ls[j] ?? ''); j++) t.push(ls[j]);
        const time = t.map((x) => x.replace(/開場\s*(\d+:\d+)/, '$1開場').replace(/開演\s*(\d+:\d+)/, '$1開演').replace('／', '・')).join('／');
        const act = kind === 'コンサート' ? actName(title) : (/^.*?『[^』]+』/.exec(title)?.[0] ?? title).slice(0, 40);
        // 『』があると検索結果の題名がそこで切れるので外す（titleName）
        out.push({ date: `${y}-${p2(d[1])}-${p2(d[2])}`, act: act.replace(/[『』]/g, ' ').replace(/\s+in$/i, '').replace(/\s+/g, ' ').trim(), genre: 'music', time });
      }
      return out;
    } },
  { v: 'kyocera', slug: 'kyocera-dome', short: '京セラドーム大阪', pages: (d) => months(d, 7).map(([y, m]) => `https://www.kyoceradome-osaka.jp/schedule/?yearId=${y}&monthId=${m}&cat=`),
    parse: (ls) => {
      const out: Day[] = [];
      for (let i = 0; i < ls.length; i++) {
        const d = /^(\d{4})年(\d+)月(\d+)日（[^）]+）$/.exec(ls[i]);
        if (!d) continue;
        const k = ls.slice(i + 1, i + 5).indexOf('日時');
        if (k < 2 || ls[i + k] !== 'コンサート') continue; // 「日時」の前が種類
        const act = ls[i + 1], title = ls[i + k - 1], body = ls.slice(i + k, i + k + 7).join('|');
        const o = /開場時間：\s*(\d+:\d+)/.exec(body)?.[1], s = /開始時間：\s*(\d+:\d+)/.exec(body)?.[1];
        out.push({ date: `${d[1]}-${p2(d[2])}-${p2(d[3])}`, genre: 'music', act: ALIAS.find(([re]) => re.test(act) || re.test(title))?.[1] ?? (act.length > 20 ? actName(title) : act), time: [o && `${o}開場`, s && `${s}開演`].filter(Boolean).join('・') });
      }
      return out;
    } },
  { v: 'budokan', slug: 'budokan', short: '日本武道館', pages: () => [1, 2, 3, 4, 5, 6].map((n) => `https://www.nipponbudokan.or.jp/event/${n > 1 ? `page/${n}/` : ''}`),
    parse: (ls) => {
      const out: Day[] = [], today = todayJST();
      for (let i = 0; i < ls.length; i++) {
        const d = /^(\d+)\/(\d+)$/.exec(ls[i]);
        if (!d || !/^\(.\)$/.test(ls[i + 1] ?? '') || ls[i + 2] !== '一般') continue; // 武道・書道の大会は入れない
        const act = ls[i + 3] === '一般' ? ls[i + 4] : ls[i + 3];
        const md = `${p2(d[1])}-${p2(d[2])}`, y = Number(today.slice(0, 4)) + (md < today.slice(5) ? 1 : 0);
        let end = i + 5; while (end < ls.length && end < i + 14 && !/^\d+\/\d+$/.test(ls[end])) end++;
        const body = ls.slice(i + 4, end).join(' '), o = [...body.matchAll(/開場：(\d+:\d+)/g)].map((x) => x[1]), s = [...body.matchAll(/開演：(\d+:\d+)/g)].map((x) => x[1]);
        if (act) out.push({ date: `${y}-${md}`, act: act.replace(/　/g, ' ').slice(0, 30), genre: 'music', time: s.map((x, j) => `${o[j] ? `${o[j]}開場・` : ''}${x}開演`).join('／') });
      }
      return out;
    } },
  // ベルーナドーム（v32.5）：予定表に時刻は無い＝空欄のまま（手で入れた時刻は消さない）。「貸切」「メンテナンス」・野球は入れない
  { v: 'belluna', slug: 'belluna-dome', short: 'ベルーナドーム', pages: (d) => months(d, 7).map(([y, m]) => `https://bellunadome.seibulions.co.jp/schedule/${y}${p2(m)}/all/index.html`),
    parse: (ls) => ls.flatMap((x, i): Day[] => {
      const d = /^(\d\d)\.(\d\d)$/.exec(x), y = ls[i + 1] ?? '', title = (ls[i + 3] ?? '').replace(/&#0?39;/g, '’');
      return d && /^20\d\d$/.test(y) && ls[i + 2] === 'コンサート' && title && title !== '詳細' ? [{ date: `${y}-${d[1]}-${d[2]}`, act: actName(title), genre: 'music', time: '' }] : [];
    }) },
];

export const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8))}`;
/** 同じ公演の続いた日を1つに（2日までの空きは休演日） */
export function groupDays(days: Day[]): { act: string; genre: Day['genre']; from: string; to: string; time: string }[] {
  const by = new Map<string, Day[]>();
  for (const d of [...days].sort((a, b) => a.date.localeCompare(b.date))) { const l = by.get(d.act) ?? []; if (!l.some((x) => x.date === d.date)) l.push(d); by.set(d.act, l); }
  const out = [];
  for (const [act, l] of by) {
    const runs: Day[][] = [];
    for (const d of l) { const r = runs.at(-1); if (r && (Date.parse(d.date) - Date.parse(r.at(-1)!.date)) / 86400_000 <= 3) r.push(d); else runs.push([d]); }
    for (const r of runs) {
      const from = r[0].date, to = r.at(-1)!.date, off: string[] = [];
      for (let d = from; d < to; d = addDays(d, 1)) if (!r.some((x) => x.date === d)) off.push(`${md(d)}は休演日`);
      const same = r.every((x) => x.time === r[0].time);
      // 時刻の分かる日と分からない日がまざるときは書かない（分からない日が「公演なし」と読まれるため・gateFirst.ts の noShow）
      const mixed = r.some((x) => x.time) && r.some((x) => !x.time);
      const main = mixed ? '' : same ? r[0].time && (r.length > 1 ? `${r.map((x) => md(x.date)).join('・')} ${r[0].time}` : r[0].time) : r.filter((x) => x.time).map((x) => `${md(x.date)} ${x.time}`).join('、'), rest = off.join('・');
      out.push({ act, genre: r[0].genre, from, to, time: main && rest ? `${main}（${rest}）` : main || rest });
    }
  }
  return out;
}

/** サッカー日本代表（SAMURAI BLUE）の国内の試合 */
const JFA_VENUES: [RegExp, keyof typeof VENUES, string][] = [[/国立競技場/, 'kokuritsu', '国立競技場'], [/札幌ドーム|プレミスト/, 'spdome', '札幌ドーム'], [/吹田/, 'suita', '吹田'], [/ピースウイング/, 'hiroshima', '広島']];
export function parseJfa(ls: string[], year: number): { date: string; cup: string; vs: string; v: keyof typeof VENUES; short: string }[] {
  const out = [];
  for (let i = 0; i < ls.length; i++) {
    const d = /^(\d+)\/(\d+)\(.(?:・祝)?\)$/.exec(ls[i]);
    if (!d || /中止|延期/.test(ls[i + 1] ?? '')) continue;
    const row = ls.slice(i + 1, i + 6), at = row.findIndex((x) => /／/.test(x)), hit = at > 0 && JFA_VENUES.find(([re]) => re.test(row[at]));
    const cup = row[0];
    if (hit && row[1] === '-' && cup.includes(String(year))) out.push({ date: `${year}-${p2(d[1])}-${p2(d[2])}`, cup: cup.slice(0, 24), vs: row[at - 1] === '-' ? '未定' : row[at - 1], v: hit[1], short: hit[2] });
  }
  return out;
}

export async function save(q: Q, e: E): Promise<'new' | 'fixed' | ''> {
  const v = VENUES[e.v];
  if (e.genre === 'sports' && !SPORTS_ONLY.has(e.slug)) return '';
  const [mine] = await q<{ id: number; time_text: string; start_date: string; end_date: string; summary: string }>('SELECT id, time_text, start_date, end_date, summary FROM events WHERE slug = $1', [e.slug]);
  if (mine) {
    const summary = e.what;
    // 予定表に時刻が無い会場（ぴあアリーナなど）：手で入れた時刻は消さない
    if (!/\d:\d\d/.test(e.time) && /\d:\d\d/.test(mine.time_text)) e = { ...e, time: mine.time_text };
    if (mine.time_text === e.time && mine.end_date === e.to && mine.summary.includes(summary)) return '';
    await q('UPDATE events SET time_text = $2, end_date = $3, summary = $4, updated_at = $5 WHERE id = $1', [mine.id, e.time, e.to, `${summary}（${v.venue}）の、グッズの列${e.genre === 'sports' ? '' : '・売り切れ'}・館内の混雑のページです。`, Date.now()]);
    return 'fixed';
  }
  // 同じ会場・同じ日のページ（手で足したもの・自動収集のもの）があれば作らない
  const [same] = await q("SELECT id FROM events WHERE prefecture = $1 AND start_date <= $3 AND end_date >= $2 AND is_sample = 0 AND published = 1 AND venue_name ~ $4 LIMIT 1", [v.pref, e.from, e.to, e.like]);
  if (same) return '';
  if (!v.lat && !e.pos) { // 位置をまだ持っていない会場：住所・会場名から探す（0円）。分からなければ次の日にもう一度
    const { locateVenue } = await import('../venueLocate');
    const hit = await locateVenue({ prefecture: v.pref, city: v.city, venue_name: v.venue, address: v.address, official_url: '', source_url: '' }).catch(() => null);
    if (!hit) return '';
    e = { ...e, pos: hit.pos };
  }
  return (await insertArenaEvent(q, e)) ? 'new' : '';
}

/** スポーツの試合は、2026-12-28 に出した分だけ（運営者の判断「Cはいったん今出したやつだけでいい」）。新しい試合は足さず、この分の時刻の変更だけ直す */
const SPORTS_ONLY = new Set(['tokyo-dome-20270103', 'tokyo-dome-20270104', 'tokyo-dome-20270309', 'samurai-blue-20270325', 'samurai-blue-20270330', 'samurai-blue-20270611', 'samurai-blue-20270615']);

export async function liveCalendarStep(): Promise<string> {
  const today = todayJST(), made: string[] = [], fixed: string[] = [], bad: string[] = [];
  const got = await Promise.all(SOURCES.map(async (s) => {
    const days: Day[] = [];
    for (const url of s.pages(today)) { const h = await fetchHtml(url).catch(() => null); if (h) days.push(...s.parse(linesOf(h), url)); }
    return { s, days };
  }));
  for (const { s, days } of got) {
    if (!days.length) { bad.push(s.short); continue; }
    for (const g of groupDays(days)) {
      if (g.to < today) continue;
      const sports = g.genre === 'sports', name = sports ? `${g.act}（${s.short}）` : `${g.act} ${s.short}公演`;
      const r = await save(db, { v: s.v, slug: `${s.slug}-${g.from.replaceAll('-', '')}`, like: { tdome: '東京ドーム(?!シティ|ホテル)', kyocera: '京セラドーム', budokan: '日本武道館', tdchall: 'Kanadevia Hall' }[s.v as string] ?? VENUES[s.v].venue, name, what: `${g.act} の公演`.replace(sports ? / の公演$/ : /^$/, ''), genre: g.genre, from: g.from, to: g.to, time: g.time });
      if (r) (r === 'new' ? made : fixed).push(name);
    }
  }
  let jfa = 0;
  for (const y of [Number(today.slice(0, 4)), Number(today.slice(0, 4)) + 1]) {
    const url = `https://www.jfa.jp/samuraiblue/schedule_result/${y}.html`, h = await fetchHtml(url).catch(() => null);
    if (!h) continue;
    jfa++;
    for (const m of parseJfa(linesOf(h), y)) {
      if (m.date < today) continue;
      const name = `サッカー日本代表戦 ${md(m.date)} ${m.short}（${m.cup}）`; // 同じ大会の試合が続くので、日にちと場所で見分ける
      const r = await save(db, { v: m.v, slug: `samurai-blue-${m.date.replaceAll('-', '')}`, like: m.v === 'kokuritsu' ? '国立競技場' : m.v === 'spdome' ? '札幌ドーム|プレミスト' : m.v === 'suita' ? '吹田' : 'ピースウイング', name,
        what: `サッカー日本代表（SAMURAI BLUE）${m.cup}・対 ${m.vs === '未定' ? '対戦国未定' : m.vs}`, genre: 'sports', from: m.date, to: m.date, time: '', url });
      if (r) (r === 'new' ? made : fixed).push(name);
    }
  }
  if (!jfa) bad.push('日本サッカー協会');
  return [made.length ? `新しい公演 ${made.length}件：${made.slice(0, 4).join('、')}${made.length > 4 ? ' など' : ''}` : '新しい公演なし', fixed.length ? `直した ${fixed.length}件` : '', bad.length ? `⚠️読めない：${bad.join('、')}` : ''].filter(Boolean).join('・');
}
