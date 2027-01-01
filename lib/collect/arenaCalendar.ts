import { q as db } from '../db';
import { todayJST } from '../dates';
import { VENUES } from '../addArenas2027';
import { fetchBinary, fetchHtml } from './web';
import { LOCAL_ARENAS } from './localArenas';
import { actName, groupDays, linesOf, months, p2, save, type Day } from './liveCalendar';

/**
 * 全国の大きなアリーナの公式の予定表から、ライブのページを作る（運営者の了承 2027-01-01「Liveやコンサートを中心に取得していく・祭りは大型のみ」・v28.9）。
 * 1日1回・0円・AIなし・robots.txt を守る。日付・時刻は公式に書かれたものだけ。載せるのはライブ・コンサートだけ（バスケ・格闘技・式典・展示・貸切は入れない）。
 * 同じ会場・同じ日のページがあれば作らない（save）。会場を増やすときは ARENAS に1件足す。
 * まだ読めない会場：バンテリンドーム・マリンメッセ福岡・GLION ARENA（予定表が画面の中で組み立てられる）、TOYOTA ARENA（1件ずつ開く必要がある）、PayPayドーム（手で足している）。
 */
/** link＝公演ごとのページ（時刻を読む） */
export type ADay = Day & { link?: string };
export type Arena = { /** 近い催ししか読めない会場：1件も無くても「読めない」とは書かない */ quiet?: boolean; /** 公演ごとのページから時刻を読む（「MM-DD」→ 開場・開演） */ detail?: (body: string) => Record<string, string>; v: keyof typeof VENUES; slug: string; short: string; like: string; n: number; url: (y: number, m: number) => string; json?: boolean; parse: (body: string, y: number, m: number) => ADay[] };

const NOT_LIVE = /LEAGUE|リーグ|選手権|競技会|大会|\bCUP\b|BOXING|ボクシング|プロレス|WRESTLING|相撲|RIZIN|格闘技|K-1|ROUND\s*\d|[ 　]vs\.?[ 　]|バレーボール|バスケ|卓球|体操|チア|フィギュア|ON ICE|成人|式典|入学式|卒業式|入社式|説明会|就職|転職|見本市|展示会|即売|販売会|集会|総会|TRANO|PRIVATE|設営|貸切|運動会|モーターショー/i;
/** 予定表の文字：&#8211; などの記号も元に戻し、画像の説明の切れはし（「…">」）は捨てる */
export const textOf = (html: string) => linesOf(html.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))).filter((x) => !/">$/.test(x));
/** だれの公演か：出演者の欄が短ければそれ、役名つきの一覧・「Coming Soon」などなら公演の題名から */
export function actOf(artist: string, title: string): string {
  const a = artist.replace(/　/g, ' ').trim(), t = title.trim();
  let n = !t || (a && a.length <= 24 && !/[/／、，：（(]|coming soon|出演/i.test(a)) ? actName(a || t) : actName(t) || t.slice(0, 40);
  n = n.replace(/\s*(?:ARENA|(?<!Travis )JAPAN|ANNIVERSARY|アリーナ(?:ツアー)?|ONE-?MAN|presents)$/i, '').trim() || n;
  return n.length > 28 && /^\S{8,}\s/.test(n) ? n.split(/\s/)[0] : n; // 長いものは、はじめのまとまりだけ
}
const T = (o?: string, s?: string) => [o && `${o}開場`, s && `${s}開演`].filter(Boolean).join('・');
const live = (d: Day) => !!d.act && !NOT_LIVE.test(`${d.act} ${d.title ?? ''}`);

export const ARENAS: Arena[] = [
  { v: 'karena', slug: 'k-arena', short: 'Kアリーナ横浜', like: 'Kアリーナ', n: 7, url: (y, m) => `https://k-arena.com/schedule/?y=${y}&m=${m}`,
    parse: (b) => {
      const ls = textOf(b), out: Day[] = [];
      for (let i = 0; i < ls.length; i++) {
        const d = /^(20\d\d)\.(\d\d)\.(\d\d)\.[A-Z]/.exec(ls[i]);
        if (!d) continue;
        const row: string[] = [];
        for (let j = i + 1; j < ls.length && j < i + 8 && !/^20\d\d(\.|$)/.test(ls[j]); j++) if (ls[j] !== '取扱公演') row.push(ls[j]);
        const k = row.findIndex((x) => /^OPEN/.test(x)), t = /OPEN\s*(\d+:\d+)\s*\/\s*START\s*(\d+:\d+)/.exec(row[k] ?? ''), names = k < 0 ? row : row.slice(0, k);
        if (names.length) out.push({ date: `${d[1]}-${d[2]}-${d[3]}`, act: actOf(names.length > 1 ? names.at(-1)! : '', names[0]), title: names[0], genre: 'music', time: T(t?.[1], t?.[2]) });
      }
      return out;
    } },
  { v: 'pia', slug: 'pia-arena', short: 'ぴあアリーナMM', like: 'ぴあアリーナ', n: 7, url: (y, m) => `https://pia-arena-mm.jp/event@p1=${y}&p2=${p2(m)}.html`,
    parse: (b, y, m) => {
      const ls = textOf(b), out: Day[] = [];
      for (let i = 0; i < ls.length; i++) {
        const d = /^(\d\d)\.(\d\d)$/.exec(ls[i]);
        if (!d || Number(d[1]) !== m || !/^(MON|TUE|WED|THU|FRI|SAT|SUN)$/.test(ls[i + 1] ?? '') || !ls[i + 2]) continue;
        const title = /^(\d\d\.\d\d|20\d\d)$/.test(ls[i + 3] ?? '') ? '' : ls[i + 3] ?? '';
        out.push({ date: `${y}-${d[1]}-${d[2]}`, act: actOf(ls[i + 2], title), title, genre: 'music', time: '' }); // 時刻は予定表に無い
      }
      return out;
    } },
  { v: 'ariake', slug: 'ariake-arena', short: '有明アリーナ', like: '有明アリーナ', n: 5, url: (_, m) => `https://ariake-arena.tokyo/event/${['', 'next/', 'two/', 'three/', 'last/'][(m - Number(todayJST().slice(5, 7)) + 12) % 12] ?? ''}`,
    parse: (b, y, m) => {
      const ls = textOf(b), out: Day[] = [], D = /^(\d+)\.(\d+) (MON|TUE|WED|THU|FRI|SAT|SUN)( -)?$/;
      for (let i = 0; i < ls.length; i++) {
        if (!D.test(ls[i])) continue;
        const days: string[] = [];
        let run = 0; // 「1.28 THU -」は次の日付まで続く
        for (; D.test(ls[i] ?? ''); i++) { const d = D.exec(ls[i])!; if (Number(d[1]) !== m) { run = 0; continue; } for (let k = run ? run + 1 : Number(d[2]); k <= Number(d[2]); k++) days.push(String(k)); run = d[4] ? Number(d[2]) : 0; }
        const end = ls.findIndex((x, j) => j > i && x === '備考'), row = ls.slice(i, end < 0 ? i + 12 : end), k = row.indexOf('公演時間'), times = row.slice(k + 1, row.indexOf('料金') > k ? row.indexOf('料金') : k + 6);
        if (k < 1 || !times.some((x) => /開演/.test(x))) continue; // 試合は「試合開始」
        const title = (/^出演者/.test(row[1] ?? '') ? row[0] : row[1]) ?? '', artist = k > 1 && !/^出演者/.test(row[1]) ? row[0] : '';
        for (const day of days) {
          const at = times.findIndex((x) => new RegExp(`^${m}\\.${day}\\b`).test(x)), next = times.findIndex((x, j) => j > at && /^\d+\.\d+/.test(x)), mine = at < 0 ? [] : times.slice(at, next < 0 ? undefined : next), use = mine.length ? mine : times.filter((x) => !/^\d+\.\d+/.test(x));
          const time = use.flatMap((x) => [...x.matchAll(/開場\s*(\d+:\d+)\s*[/／]\s*開演\s*(\d+:\d+)/g)].map((t) => T(t[1], t[2]))).join('／');
          out.push({ date: `${y}-${p2(m)}-${p2(day)}`, act: actOf(artist, title === '公演時間' ? row[0] : title), title, genre: 'music', time });
        }
        i--;
      }
      return out;
    } },
  { v: 'osakajo', slug: 'osakajo-hall', short: '大阪城ホール', like: '大阪城ホール', n: 7, url: (y, m) => `https://www.osaka-johall.com/event/?ym=${y}${p2(m)}`,
    parse: (b, y, m) => {
      const ls = textOf(b), out: Day[] = [], from = ls.lastIndexOf('イベント名');
      for (let i = Math.max(0, from); i < ls.length; i++) {
        if (!/^\d{1,2}$/.test(ls[i]) || !/^（.(・祝)?）$/.test(ls[i + 1] ?? '') || !ls[i + 2]) continue;
        let end = i + 3; while (end < ls.length && end < i + 24 && !(/^\d{1,2}$/.test(ls[end]) && /^（.(・祝)?）$/.test(ls[end + 1] ?? ''))) end++;
        const row = ls.slice(i + 2, end), at = row.indexOf('音楽・芸能');
        if (at < 0 || row[at + 1] !== 'アリーナ') continue;
        const val = (k: string) => { const x = row[row.indexOf(k) + 1] ?? ''; return row.includes(k) && /^\d+:\d+/.test(x) ? x.split(/[/／]/).map((z) => z.trim()) : []; }, o = val('開場'), s = val('開演');
        out.push({ date: `${y}-${p2(m)}-${p2(ls[i])}`, act: actOf('', row[0]), title: row[0], genre: 'music', time: s.map((x, j) => T(o[j], x)).join('／') });
      }
      return out;
    } },
  { v: 'yoyogi', slug: 'yoyogi-daiichi', short: '代々木第一体育館', like: '代々木.*第[一1]体育館', n: 7, url: (y, m) => `https://www.jpnsport.go.jp/yoyogi/event/1st_${y}${p2(m)}.html`,
    parse: (b) => {
      const ls = textOf(b), out: Day[] = [], D = /^(\d{4})年(\d+)月(\d+)日\(.曜\)$/, SKIP = /^(別ウィンドウで開く|公式サイト|お問合わせ先：.*|開場時間|開始時間|\d+時\d+分|\(.曜\)|\d+日|\d+|現在|.*月のイベント|件のイベントが予定されています。)$/;
      const at = (t?: string) => { const x = /^(\d+)時(\d+)分$/.exec(t ?? ''); return x ? `${Number(x[1])}:${x[2]}` : undefined; };
      for (let i = 0; i < ls.length; i++) {
        const d = D.exec(ls[i]);
        if (!d) continue;
        const names: string[] = [];
        for (let j = i - 1; j > i - 4 && j >= 0 && !SKIP.test(ls[j]); j--) names.unshift(ls[j]);
        let end = i + 1; while (end < ls.length && end < i + 18 && !D.test(ls[end])) end++;
        const row = ls.slice(i, end), o = at(row[row.indexOf('開場時間') + 1]), s = at(row[row.indexOf('開始時間') + 1]);
        const all = names.join(' ');
        if (!names.length || (names.length < 2 && !/LIVE|TOUR|CONCERT|FES|ライブ|ツアー|コンサート/i.test(all)) || NOT_LIVE.test(all)) continue;
        out.push({ date: `${d[1]}-${p2(d[2])}-${p2(d[3])}`, act: /^(DAY\b|["“「])/.test(names[1] ?? '') ? actOf('', names[0].replace(/「.*$/, '')) : actOf(names.length > 1 ? names[0] : '', names[1] ?? names[0]), title: all, genre: 'music', time: T(row.includes('開場時間') ? o : undefined, row.includes('開始時間') ? s : undefined) });
      }
      return out;
    } },
  { v: 'yokoari', slug: 'yokohama-arena', short: '横浜アリーナ', like: '横浜アリーナ', n: 7, json: true, url: (y, m) => `https://www.yokohama-arena.co.jp/event/${y}${p2(m)}?_format=json`,
    parse: (b) => {
      const rows = JSON.parse(b) as { date2?: string; category?: string; title?: string; artist?: string | null; ev_open?: string[]; ev_start?: string[] }[];
      const hm = (x?: string[]) => (x ?? []).flatMap((z) => String(z).split(/[/／\s]+/)).filter((z) => /^\d+:\d\d$/.test(z));
      return rows.flatMap((r) => {
        if (!r.title || r.category !== '1' || !/^\d{4}-\d\d-\d\d$/.test(r.date2 ?? '')) return []; // 1＝コンサート
        const o = hm(r.ev_open), s = hm(r.ev_start), title = r.title.replace(/^(STARTS presents|ニッポン放送)\s+/, '');
        return [{ date: r.date2!, act: actOf(typeof r.artist === 'string' ? r.artist : '', title), title, genre: 'music' as const, time: s.map((x, i) => T(o[i], x)).join('／') }];
      });
    } },
  { v: 'igarena', slug: 'ig-arena', short: 'IGアリーナ', like: 'IGアリーナ', n: 1, url: () => 'https://www.ig-arena.jp/events/', // 今月の分だけ読める
    parse: (b) => {
      const ls = textOf(b), out: Day[] = [];
      for (let i = 0; i < ls.length; i++) {
        const a = /^(\d+)\.(\d+)$/.exec(ls[i]);
        if (!a || !/^20\d\d$/.test(ls[i - 1] ?? '') || !/^（.）$/.test(ls[i + 1] ?? '')) continue;
        const y = ls[i - 1], days = [`${y}-${p2(a[1])}-${p2(a[2])}`];
        let j = i + 2;
        while (/^[・〜～]$/.test(ls[j] ?? '') && /^\d+\.\d+$/.test(ls[j + 1] ?? '')) { const [mm, dd] = ls[j + 1].split('.'); days.push(`${y}-${p2(mm)}-${p2(dd)}`); j += 3; }
        const title = ls[j] ?? '';
        for (const date of days) out.push({ date, act: actOf('', title), title, genre: 'music', time: '' });
      }
      return out;
    } },
  { v: 'ssa', slug: 'gmo-arena', short: 'GMOアリーナさいたま', like: 'GMOアリーナ|さいたまスーパーアリーナ', n: 7, url: (y, m) => `https://arena.gmo/schedule/${y}/${p2(m)}/`,
    parse: (b) => {
      const ls = textOf(b), out: Day[] = [];
      for (let i = 0; i < ls.length; i++) {
        const d = ls[i] === '開催日：' && /^(\d{4})\/(\d\d)\/(\d\d)\(.\) [～〜] (\d{4})\/(\d\d)\/(\d\d)/.exec(ls[i + 1] ?? '');
        if (!d) continue;
        let end = i + 2; while (end < ls.length && ls[end] !== '開催日：' && end < i + 24) end++;
        const row = ls.slice(i + 2, end), place = row[row.indexOf('会場タイプ') + 1] ?? '';
        if (!row.includes('コンサート・ショー') || !/アリーナ|スタジアム/.test(place)) continue;
        const a = `${d[1]}-${d[2]}-${d[3]}`, z = `${d[4]}-${d[5]}-${d[6]}`, n = Math.round((Date.parse(z) - Date.parse(a)) / 86400_000);
        if (n > 5) continue;
        for (let k = 0; k <= n; k++) out.push({ date: new Date(Date.parse(a) + k * 86400_000).toISOString().slice(0, 10), act: actOf('', row[0]), title: row[0], genre: 'music', time: '' });
      }
      return out;
    } },
];

/** 予定表1か月分の中身（robots.txt で断られた・開けないときは null） */
async function get(a: Arena, url: string): Promise<string | null> {
  if (!a.json) return fetchHtml(url).catch(() => null);
  const f = await fetchBinary(url, 1_000_000).catch(() => null);
  return f && /json/.test(f.type) ? f.data.toString('utf8') : null;
}
/** 会場ごとの、これからのライブ（重なりは1つに） */
export async function readArena(a: Arena, today = todayJST()): Promise<Day[]> {
  const out: ADay[] = [];
  for (const [y, m] of months(today, a.n)) {
    const body = await get(a, a.url(y, m));
    if (body) try { out.push(...a.parse(body, y, m)); } catch { /* 作りが変わった月は飛ばす */ }
  }
  const list = out.filter((d) => d.date >= today && live(d)).filter((d, i, l) => l.findIndex((x) => x.date === d.date && x.act === d.act) === i).sort((p, q) => p.date.localeCompare(q.date));
  if (a.detail) for (const link of [...new Set(list.flatMap((d) => (d.link ? [d.link] : [])))].slice(0, 7)) { // 近い順に7件まで（ほかの分は日が近づいたら）
    const body = await get(a, link), at = body ? a.detail(body) : {};
    for (const d of list) if (d.link === link && at[d.date.slice(5)]) d.time = at[d.date.slice(5)];
  }
  return list;
}

export async function arenaCalendarStep(): Promise<string> {
  const made: string[] = [], fixed: string[] = [], bad: string[] = [];
  const got = await Promise.all([...ARENAS, ...LOCAL_ARENAS].map(async (a) => ({ a, days: await readArena(a) })));
  for (const { a, days } of got) {
    if (!days.length) { if (!a.quiet) bad.push(a.short); continue; }
    for (const g of groupDays(days)) {
      const name = `${g.act} ${a.short}公演`;
      const r = await save(db, { v: a.v, slug: `${a.slug}-${g.from.replaceAll('-', '')}`, like: a.like, name, what: `${g.act} の公演`, genre: 'music', from: g.from, to: g.to, time: g.time });
      if (r) (r === 'new' ? made : fixed).push(name);
    }
  }
  return [made.length ? `新しい公演 ${made.length}件：${made.slice(0, 4).join('、')}${made.length > 4 ? ' など' : ''}` : '新しい公演なし', fixed.length ? `直した ${fixed.length}件` : '', bad.length ? `⚠️読めない：${bad.join('、')}` : ''].filter(Boolean).join('・');
}
