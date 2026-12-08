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

/** 調べる番か（lastAt＝前に調べた時刻。0＝まだ）。最終確認の日〜開催日のあいだで、その日以降まだ調べていなければ（回りきらなければ当日の朝まで） */
export function tempDue(start: string, lastAt: number, today: string, finalDay?: string | null): boolean {
  if (!lastAt) return true;
  const f = finalDayOf(start, finalDay);
  return isFinalWindow(start, today, finalDay) && lastAt < dayStartMs(f);
}

/** 最終確認の期間か（すでに臨時の情報があっても、追加・変更を探す） */
export const isFinalWindow = (start: string, today: string, finalDay?: string | null) => today >= finalDayOf(start, finalDay) && today <= start;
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
