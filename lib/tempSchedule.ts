import { addDays } from './dates';

/**
 * 公式の臨時駐車場・交通規制などを調べるタイミング（運営者の判断・2026-11）：
 * 「集めたとき（まだ一度も調べていない）」と「開催の前日（その日まだ調べていない）」の2回だけ。
 * 中身が前と同じなら AI には読ませない（ページの指紋＝ハッシュで判定）ので、前日の調べ直しも変わっていなければ0円。
 */
const dayStartMs = (day: string) => Date.parse(`${day}T00:00:00+09:00`);

/**
 * 最終確認の日（運営者の判断・2026-12）：ふつうは開催の前日。大型イベントが重なって前日に回りきらない日は、
 * 小さいイベントほど早め（最大5日前）に最終確認し、大型ほど直前（前日）に調べる。決めるのは `planFinalDays`（events.final_day）。
 */
export const finalDayOf = (start: string, finalDay?: string | null) => finalDay || addDays(start, -1);

/**
 * 初詣・年越しの途中の確認（運営者の判断 2026-12：初詣の臨時駐車場・交通規制は12月の中ごろ〜後半に発表されることが多く、
 * 前日（12/31）の確認だけでは検索が増える時期にページが薄いまま）。期間が12/31〜1/3に重なるものだけ、12/17と12/26にも調べる。
 * 公式サイトは中身が前と同じなら AI に読ませない（0円）。
 */
export const NEW_YEAR_CHECKS = ['12-17', '12-26'];
/** 初詣・年越しのイベント（期間が12/31〜1/3に重なる）なら、その年の途中の確認日（新しい順ではなく日付の順）。違えば空 */
export function newYearChecks(start: string, end?: string | null): string[] {
  if (!end) return [];
  const y = Number(start.slice(0, 4)) - (start.slice(5, 7) === '12' ? 0 : 1);
  if (!(start <= `${y + 1}-01-03` && end >= `${y}-12-31`)) return [];
  return NEW_YEAR_CHECKS.map((md) => `${y}-${md}`);
}
/** いま有効な途中の確認日（今日までに来ていて、最終確認の日より前）。無ければ空 */
export function newYearCheckDay(start: string, end: string | null | undefined, today: string, finalDay?: string | null): string {
  const f = finalDayOf(start, finalDay);
  return newYearChecks(start, end).filter((d) => d <= today && today < f).pop() ?? '';
}

/**
 * 早めに載せたイベントの途中の確認（2026-12：開催の最大90日前から載せるようにしたため、前日まで古い・薄い情報のままにしない）。
 * 開催の2週間前より14日以上前に調べたきりのものだけ、2週間前に1回見直す。中身が同じなら AI に読ませない（0円）。
 */
export const MID_CHECK_DAYS = 14;
export function midCheckDue(start: string, lastAt: number, today: string, finalDay?: string | null): boolean {
  const mid = addDays(start, -MID_CHECK_DAYS);
  return lastAt > 0 && today >= mid && today < finalDayOf(start, finalDay) && lastAt < dayStartMs(addDays(mid, -14));
}

/** 調べる番か（lastAt＝前に調べた時刻。0＝まだ）。最終確認の日〜開催日のあいだで、その日以降まだ調べていなければ（回りきらなければ当日の朝まで）。
 *  初詣・年越しのイベントは、12/17・12/26 の途中の確認も（end を渡したとき） */
export function tempDue(start: string, lastAt: number, today: string, finalDay?: string | null, end?: string | null): boolean {
  if (!lastAt) return true;
  const ny = newYearCheckDay(start, end, today, finalDay);
  if (ny && lastAt < dayStartMs(ny)) return true;
  if (midCheckDue(start, lastAt, today, finalDay)) return true;
  const f = finalDayOf(start, finalDay);
  return isFinalWindow(start, today, finalDay) && lastAt < dayStartMs(f);
}

/** 最終確認の期間か（すでに臨時の情報があっても、追加・変更を探す） */
export const isFinalWindow = (start: string, today: string, finalDay?: string | null) => today >= finalDayOf(start, finalDay) && today <= start;
/** すでに臨時の情報があっても追加・変更を探す期間か（最終確認の期間、または初詣・年越しの途中の確認の期間） */
export const searchAgainWindow = (start: string, end: string | null | undefined, today: string, finalDay?: string | null) =>
  isFinalWindow(start, today, finalDay) || !!newYearCheckDay(start, end, today, finalDay);
export const FINAL_CAP = 48; // 1日に最終確認できる数の目安（15分ごとに1件・ほかの処理と順番を分け合う）
export const FINAL_EARLIEST = 5; // いちばん早くて開催の5日前
/**
 * 最終確認の日を割り振る（純粋な計算）：大きい順に、まず前日、いっぱいなら2日前、3日前…（最大5日前・今日より前にはしない）。
 * どこもいっぱいなら前日（回りきらなければ当日の朝）。すでに確認済みのものは動かさず、その日の数に入れる。
 */
export function assignFinalDays(rows: { id: number; start: string; size: number; done?: string }[], today: string, cap = FINAL_CAP): Map<number, string> {
  const load = new Map<string, number>();
  for (const r of rows) if (r.done) load.set(r.done, (load.get(r.done) ?? 0) + 1);
  const out = new Map<number, string>();
  const todo = rows.filter((r) => !r.done).sort((a, b) => b.size - a.size || a.start.localeCompare(b.start));
  for (const r of todo) {
    let day = '';
    for (let k = 1; k <= FINAL_EARLIEST; k++) {
      const d = addDays(r.start, -k);
      if (d < today) break;
      if ((load.get(d) ?? 0) < cap) { day = d; break; }
    }
    if (!day) day = addDays(r.start, -1) < today ? today : addDays(r.start, -1);
    load.set(day, (load.get(day) ?? 0) + 1);
    out.set(r.id, day);
  }
  return out;
}
