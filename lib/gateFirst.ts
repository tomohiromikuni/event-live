import { addDays } from './dates';
/**
 * ライブ・試合の日の並び（運営者の依頼 2026-12-28・v23.81）：始まる前は「入場の列」を先に、始まったら「グッズ」を先に。
 * 開催時間の文（events.time_text）から、その日の開場・開演を読む。1日2回公演は、2回目の開場〜開演も入場を先に。
 * 時刻が書かれていない日は並びを決めるためだけの目安（展示場は12時・ほかは17時まで入場が先）で、画面には書かない。
 */
const SUMO = /大相撲/; // 一日じゅう入れるので、入場が先なのは幕内の前（15時）まで
const EXPO = /メッセ|ビッグサイト|国際展示場|インテックス|Expo/i;
const min = (h: string, m: string) => Number(h) * 60 + Number(m);

/** その日の分だけを取り出す（「1/9 …、1/10 …」「1/28・29 …」「1/1〜3 …」「両日とも …」） */
function partOf(text: string, day: string): string {
  const M = Number(day.slice(5, 7)), D = Number(day.slice(8, 10));
  const re = /(\d{1,2})\/(\d{1,2})((?:[・〜]\d{1,2}(?![\d:/]))*)/g, hits = [...text.matchAll(re)];
  if (!hits.length) return text;
  // 日付が続けて並ぶとき（3/6・7、3/8）は、あとの日付の文を前の日付にも使う
  const seg = hits.map((h, i) => ({ h, body: text.slice(h.index + h[0].length, hits[i + 1]?.index ?? text.length) }));
  for (let i = seg.length - 2; i >= 0; i--) if (!/[^\s・、,]/.test(seg[i].body)) seg[i].body = seg[i + 1].body;
  const mine = seg.find(({ h }) => {
    if (Number(h[1]) !== M) return false;
    let prev = Number(h[2]);
    if (prev === D) return true;
    for (const x of h[3].matchAll(/([・〜])(\d+)/g)) { const n = Number(x[2]); if (n === D || (x[1] === '〜' && prev < D && D < n)) return true; prev = n; }
    return false;
  });
  return mine ? mine.body : text.slice(0, hits[0].index);
}

/** その日の開場・始まる時刻（0時からの分） */
export function showTimes(text: string, day: string): { open: number[]; start: number[]; /** 終演・終了（日をまたぐときは24時間を足した分） */ end: number[]; shows: boolean } {
  const t = partOf(text, day), open: number[] = [], start: number[] = [], end: number[] = [];
  for (const x of t.matchAll(/(\d{1,2}):(\d{2})/g)) {
    const a = t.slice(x.index + x[0].length).trimStart(), b = t.slice(0, x.index).trimEnd(), v = min(x[1], x[2]);
    if (/^(開場|開門)/.test(a) || /(開場|開門)$/.test(b)) open.push(v);
    else if (/^(終演|終了)/.test(a) || (/^まで/.test(a) && !/最終入場$/.test(b)) || /((終演|終了)(は|：|:)?|[〜～~])\s*(翌朝?)?$/.test(b)) end.push(/翌朝?$/.test(b) || v < Math.min(...start, ...open) ? v + 1440 : v);
    else if (!/^(終演|終了|まで|ごろ通過)/.test(a) && !/(終演|終了|〜|翌朝|最終入場)$/.test(b)) start.push(v);
  }
  return { open: open.sort((p, q) => p - q), start: start.sort((p, q) => p - q), end: end.sort((p, q) => p - q), shows: /開演/.test(t) };
}

/**
 * 期間の途中の、公演の無い日か（「12/28は休演日」「1/10・12は公演なし」「2/20・21・27・28 …」の間の日）。
 * ほかの日には時刻が書かれているのに、その日の時刻が何も無いとき。時刻がどこにも書かれていない公演は false（分からないだけ）
 */
export function noShow(e: { time_text?: string | null; start_date: string; end_date: string }, day: string): boolean {
  if (e.start_date === e.end_date) return false;
  const has = (d: string) => { const s = showTimes(e.time_text ?? '', d); return s.start.length + s.open.length + s.end.length > 0; };
  if (has(day)) return false;
  for (let d = e.start_date, i = 0; d <= e.end_date && i < 40; d = addDays(d, 1), i++) if (d !== day && has(d)) return true;
  return false;
}

/** 1時間以内に始まるなら、その時刻（ミリ秒）。時刻が書かれていない日・休みの日は null（スマホの管理ページで赤くする・2026-12-31） */
export function startsSoon(e: { time_text?: string | null; start_date: string; end_date: string }, now = Date.now()): number | null {
  for (const t of [now, now + 3600_000]) { // 23時台は、日付が変わってすぐ始まるものも見る
    const day = new Date(t + 9 * 3600_000).toISOString().slice(0, 10);
    if (day < e.start_date || day > e.end_date) continue;
    const at = showTimes(e.time_text ?? '', day).start.map((m) => Date.parse(`${day}T00:00:00+09:00`) + m * 60_000).find((x) => x > now && x - now <= 3600_000);
    if (at) return at;
  }
  return null;
}

/** 「販売は終わっていた」のボタンを出しはじめる時刻＝その日の最初の開演（ライブ・スポーツだけ・無ければ 0） */
export const goodsEndFrom = (e: { time_text?: string | null; venue_name?: string | null; genre_slug: string }, day: string) => (e.genre_slug === 'music' || e.genre_slug === 'sports' ? gateWindows(e, day)[0][1] : 0);

/** 「入場の列」を先に出す時間帯（[はじめ, おわり] のミリ秒） */
export function gateWindows(e: { name?: string; time_text?: string | null; venue_name?: string | null }, day: string): [number, number][] {
  const { open, start, shows } = showTimes(e.time_text ?? '', day), at = (m: number) => Date.parse(`${day}T00:00:00+09:00`) + m * 60_000;
  if (!start.length) return [[at(0), at(SUMO.test(e.name ?? '') ? 15 * 60 : EXPO.test(e.venue_name ?? '') ? 12 * 60 : 17 * 60)]];
  return start.flatMap((s, i): [number, number][] => {
    if (!i) return [[at(0), at(s)]];
    const o = open.filter((x) => x > start[i - 1] && x < s).pop() ?? (shows ? s - 60 : undefined); // 同じ日の第2試合は入れ替えが無いので入れない
    return o === undefined ? [] : [[at(o), at(s)]];
  });
}
