import { q as db } from '../db';
import { todayJST } from '../dates';
import { VENUES } from '../addArenas2027';
import { fetchHtml } from './web';
import { actName, linesOf, md, p2, save } from './liveCalendar';

/**
 * にじさんじ・ホロライブ・ミュージカル『刀剣乱舞』の公式日程から、大きな会場の公演のページを作る（運営者の依頼 2026-12-28・v23.76）。
 * 会場の予定表（liveCalendar.ts）だけでは、ぴあアリーナ・有明アリーナなど予定表を自動で読めない会場の公演が漏れるため。
 * 1日1回・0円・AIなし・robots.txt を守る。日付・会場・時刻は公式に書かれたものだけ。会場が1つに決まらないもの・下の一覧に無い会場（小さなホール・配信だけ）は作らない。
 */
type VK = keyof typeof VENUES;
/** 公式の書き方 → 会場・今あるページを探す言葉・短い名前 */
const HALLS: [RegExp, VK, string, string][] = [
  [/日本武道館|NIPPON BUDOKAN/i, 'budokan', '日本武道館', '日本武道館'], [/Kアリーナ横浜|\bK-?ARENA/i, 'karena', 'Kアリーナ', 'Kアリーナ横浜'], [/横浜アリーナ|YOKOHAMA ARENA/i, 'yokoari', '横浜アリーナ', '横浜アリーナ'],
  [/ぴあアリーナ(?:MM)?|PIA ARENA(?: MM)?/i, 'pia', 'ぴあアリーナ', 'ぴあアリーナMM'], [/有明アリーナ|ARIAKE ARENA/i, 'ariake', '有明アリーナ', '有明アリーナ'], [/GMO ?アリーナ|GMO ARENA|さいたまスーパーアリーナ/i, 'ssa', 'GMOアリーナ|さいたまスーパーアリーナ', 'GMOアリーナさいたま'],
  [/Kanadevia Hall/i, 'tdchall', 'Kanadevia Hall|TOKYO DOME CITY HALL', 'Kanadevia Hall'], [/東京ガーデンシアター|TOKYO GARDEN THEATER/i, 'garden', 'ガーデンシアター', '東京ガーデンシアター'], [/幕張メッセ|MAKUHARI MESSE/i, 'messe', '幕張メッセ', '幕張メッセ'],
  [/東京ドーム(?!シティ|ホテル)|TOKYO DOME(?! CITY)/i, 'tdome', '東京ドーム(?!シティ|ホテル)', '東京ドーム'], [/ベルーナドーム|Belluna Dome/i, 'belluna', 'ベルーナドーム', 'ベルーナドーム'], [/京セラドーム/, 'kyocera', '京セラドーム', '京セラドーム大阪'], [/大阪城ホール/, 'osakajo', '大阪城ホール', '大阪城ホール'], [/TOYOTA ARENA TOKYO/i, 'toyota', 'TOYOTA ARENA', 'TOYOTA ARENA TOKYO'],
  [/GLION ARENA/i, 'glion', 'GLION', 'GLION ARENA KOBE'], [/IGアリーナ|\bIG ARENA/i, 'igarena', 'IGアリーナ', 'IGアリーナ'], [/マリンメッセ福岡 ?A館/, 'marinemesse', 'マリンメッセ', 'マリンメッセ福岡'], [/サンドーム福井/, 'sundome', 'サンドーム福井', 'サンドーム福井'], [/ららアリーナ|LaLa ?arena/i, 'lala', 'ららアリーナ|LaLa ?arena', 'ららアリーナ東京ベイ'], [/Aichi Sky Expo/i, 'skyexpo', 'Sky Expo|愛知県国際展示場', 'Aichi Sky Expo'],
];
/** 会場が1つに決まるときだけ返す */
function hallIn(lines: string[]) {
  const hit = HALLS.filter(([re]) => lines.some((l) => re.test(l)));
  return hit.length === 1 ? hit[0] : null;
}
export type Show = { slug: string; name: string; what: string; hall: (typeof HALLS)[number]; from: string; to: string; time: string; url: string };
const iso = (y: string | number, m: string, d: string) => `${y}-${p2(m)}-${p2(d)}`;
const slugOf = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

/** にじさんじ：イベント一覧（ページに埋め込まれたデータ）の、これからのもの */
export function nijisanjiList(html: string, today: string) {
  const out: { title: string; dates: string[]; url: string }[] = [], seen = new Set<string>();
  for (const m of html.matchAll(/"title":"((?:[^"\\]|\\.)*)","displayDate":"([^"]*)","url":"(https:\/\/www\.nijisanji\.jp\/events\/[^"]+)"/g)) {
    const dates = [...m[2].matchAll(/(\d{4})年(\d+)月(\d+)日/g)].map((x) => iso(x[1], x[2], x[3])).sort();
    if (!dates.length || dates.at(-1)! < today || seen.has(m[3])) continue;
    seen.add(m[3]);
    let title = m[1]; try { title = JSON.parse(`"${m[1]}"`); } catch { /* そのまま */ }
    out.push({ title, dates, url: m[3] });
  }
  return out;
}
/** 特設サイト：会場は「日付の入った行」か「会場の名前だけの行」から（紹介文に出てくるほかの会場は見ない） */
export function nijisanjiShow(ls: string[], e: { title: string; dates: string[]; url: string }): Show | null {
  const [y, m, d] = e.dates[0].split('-').map(Number);
  const day = new RegExp(`${y}\\s*[.年/]\\s*0?${m}\\s*[.月/]\\s*0?${d}(?!\\d)`);
  const hall = hallIn(ls.filter((l) => l.length <= 160 && (day.test(l) || HALLS.some(([re]) => l.replace(re, '').trim() === ''))));
  if (!hall) return null;
  const top = ls.slice(0, 60).join(' '), o = /OPEN\D{0,4}(\d{1,2}:\d\d)/.exec(top)?.[1], s = /START\D{0,4}(\d{1,2}:\d\d)/.exec(top)?.[1];
  const act = actName(e.title).replace(/[『』]/g, ' ').trim();
  return { slug: `nijisanji-${slugOf(e.url.split('/events/')[1])}`, name: `にじさんじ ${act} ${hall[3]}公演`, what: `にじさんじ「${e.title}」`, hall, from: e.dates[0], to: e.dates.at(-1)!, time: [o && `${o}開場`, s && `${s}開演`].filter(Boolean).join('・'), url: e.url };
}

/** ホロライブ：公式サイトのイベント1件のページ */
export function hololiveShow(ls: string[], url: string): Show | null {
  const at = ls.findIndex((l, i) => /^20\d\d\.$/.test(l) && /^\d+\.\d+$/.test(ls[i + 1] ?? ''));
  if (at < 0) return null;
  const day = (i: number) => (/^20\d\d\.$/.test(ls[i] ?? '') && /^\d+\.\d+$/.test(ls[i + 1] ?? '') ? iso(ls[i].slice(0, 4), ...(ls[i + 1].split('.') as [string, string])) : '');
  const from = day(at), w = ls[at + 2] ?? '';
  if (/運営中/.test(w)) return null; // 公式ショップ
  const more = /-$/.test(w), to = more ? day(at + 3) : from, title = ls[at + (more ? 6 : 3)] ?? '';
  if (!to || !title || (Date.parse(to) - Date.parse(from)) / 86400_000 > 7) return null;
  const v = ls.findIndex((l) => l === '会場'), hall = v > 0 ? hallIn([ls[v + 1] ?? '']) : null;
  if (!hall) return null;
  // 「2027年2月13日（土） 開場 16:30 / 配信開始 17:30 / 開演 18:00」のように1行に書かれているときだけ
  const t = ls.slice(at, v).map((l) => /(\d+)月(\d+)日.*開場\s*(\d+:\d+).*開演\s*(\d+:\d+)/.exec(l)).filter((x) => !!x).map((x) => ({ d: `${Number(x[1])}/${Number(x[2])}`, t: `${x[3]}開場・${x[4]}開演` }));
  const time = !t.length ? '' : t.every((x) => x.t === t[0].t) ? `${t.length > 1 ? `${t.map((x) => x.d).join('・')} ` : ''}${t[0].t}` : t.map((x) => `${x.d} ${x.t}`).join('、');
  const act = actName(title.replace(/\s*Supported By.*$/i, '')).replace(/[『』]/g, ' ').trim();
  return { slug: `hololive-${slugOf(url.split('/events/')[1] ?? '')}`, name: `${/hololive|ホロライブ/i.test(act) ? '' : 'ホロライブ '}${act} ${hall[3]}${/EXPO/i.test(act) ? '' : '公演'}`, what: title.slice(0, 80), hall, from, to, time, url };
}

/** ミュージカル『刀剣乱舞』：公演のページの「期間の行 → 会場の行」 */
export function toukenShows(ls: string[], title: string, url: string): Show[] {
  const out: Show[] = [], show = title.split('|')[0].replace(/ミュージカル\s*『刀剣乱舞』/, '').replace(/[～〜~『』]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!show) return out;
  for (let i = 0; i < ls.length - 1; i++) {
    const m = /^(\d{4})年(\d+)月(\d+)日[（(][^）)]*[）)]\s*[～〜~]\s*(?:(\d{4})年)?(\d+)月(\d+)日[（(][^）)]*[）)]$/.exec(ls[i]), hall = m && hallIn([ls[i + 1]]);
    if (!m || !hall) continue;
    const from = iso(m[1], m[2], m[3]), to = iso(m[4] ?? m[1], m[5], m[6]);
    out.push({ slug: `touken-${slugOf(url.split('/pages/')[1] ?? '')}-${from.replaceAll('-', '')}`, name: `${show} ${VENUES[hall[1]].pref.replace(/[都府県]$/, '')}公演（ミュージカル刀剣乱舞・${hall[3]}）`, what: `ミュージカル『刀剣乱舞』${show}`, hall, from, to, time: '', url });
  }
  return out;
}

export async function fanCalendarStep(): Promise<string> {
  const today = todayJST(), bad: string[] = [], get = (u: string) => fetchHtml(u).catch(() => null);
  const got = await Promise.all([
    (async () => {
      const h = await get('https://www.nijisanji.jp/events'), out: Show[] = [], list = h ? nijisanjiList(h, today) : [];
      if (!list.length) bad.push('にじさんじ');
      for (const e of list.slice(0, 15)) { const p = await get(e.url), s = p && nijisanjiShow(linesOf(p), e); if (s) out.push(s); }
      return out;
    })(),
    (async () => {
      const top = 'https://hololive.hololivepro.com/events/', urls = new Set<string>(), out: Show[] = [];
      for (const u of [top, `${top}?paged=2`, `${top}?paged=3`]) { const h = await get(u); for (const m of (h ?? '').matchAll(/<a[^>]+href="(https:\/\/hololive\.hololivepro\.com\/events\/[a-z0-9-]+\/)"/g)) if (!/\/(shop|popup|feed|c\d+)/.test(m[1])) urls.add(m[1]); }
      if (!urls.size) bad.push('ホロライブ');
      for (const u of [...urls].slice(0, 15)) { const p = await get(u), s = p && hololiveShow(linesOf(p), u); if (s) out.push(s); }
      return out;
    })(),
    (async () => {
      const top = 'https://musical-toukenranbu.jp', h = await get(`${top}/`), out: Show[] = [];
      const pages = [...new Set([...(h ?? '').matchAll(/href="(\/pages\/[a-z0-9_]*20\d\d)"/g)].map((m) => m[1]))];
      if (!h) bad.push('刀剣乱舞');
      for (const p of pages.slice(0, 8)) { const x = await get(top + p); if (x) out.push(...toukenShows(linesOf(x), /<title>([\s\S]*?)<\/title>/.exec(x)?.[1] ?? '', top + p)); }
      return out;
    })(),
  ]);
  const made: string[] = [], fixed: string[] = [];
  for (const s of got.flat()) {
    if (s.to < today) continue;
    const r = await save(db, { v: s.hall[1], slug: s.slug, like: s.hall[2], name: s.name, what: s.what, genre: 'music', from: s.from, to: s.to, time: s.time, url: s.url });
    if (r) (r === 'new' ? made : fixed).push(`${s.name} ${md(s.from)}`);
  }
  return [`これからの公演 ${got.flat().filter((s) => s.to >= today).length}件を確認`, made.length ? `新しい公演 ${made.length}件：${made.slice(0, 4).join('、')}${made.length > 4 ? ' など' : ''}` : '新しい公演なし', fixed.length ? `直した ${fixed.length}件` : '', bad.length ? `⚠️読めない：${bad.join('、')}` : ''].filter(Boolean).join('・');
}
