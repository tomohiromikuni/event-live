/**
 * 優先の目安（運営者の判断・2026-12）：
 * - 車で来る人が多いイベント（駐車場・シャトルの情報がある）を優先
 * - 期間限定（短いもの）を優先。期間の長いイルミネーションなどは、クリスマス当日やイブ以外は混みにくいので後ろへ
 * - 年末年始（12/20〜1/10 に重なるもの）は必ず厚く
 */
/** いまの年末年始の期間（12/20〜翌1/10）。12月以降は今年、1〜11月は前の年の年末年始 */
export function yearEndWindow(today: string): [string, string] {
  const y = Number(today.slice(0, 4)) - (Number(today.slice(5, 7)) >= 11 ? 0 : 1);
  return [`${y}-12-20`, `${y + 1}-01-10`];
}
/** SQL：期間が年末年始に重なる（events e を前提） */
export const yearEndSql = (p1: string, p2: string) => `(e.start_date <= ${p2} AND e.end_date >= ${p1})`;
/** SQL：期間が30日を超える長いもの（イルミネーション・常設の催しなど） */
export const LONG_SQL = `((e.end_date::date - e.start_date::date) > 30)`;
/** 期間の日数（開始と終了の差・最低1日） */
export function spanDays(start: string, end: string): number {
  return Math.max(1, Math.round((Date.parse(end) - Date.parse(start)) / 86400_000) + 1);
}
