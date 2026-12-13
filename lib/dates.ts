/** 日本時間ベースの日付ユーティリティ。日付は 'YYYY-MM-DD' 文字列で扱う。 */
export function todayJST(now = Date.now()): string {
  return new Date(now + 9 * 3600_000).toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  const d = new Date(date + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * 開始日の年の読み違いを直す（2026-12：「12/25〜2/3」を 2025-12-25〜2027-02-03 と読み、1年以上の期間・去年の年がタイトルに出ていた）。
 * 期間が330日を超え、開始日を1年後にしても終了日より前なら、開始日を1年後にする。
 */
export function fixYearSlip(start: string | null, end: string | null): string | null {
  if (!start || !end || !/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) return start;
  const days = (Date.parse(end) - Date.parse(start)) / 86_400_000;
  const next = `${Number(start.slice(0, 4)) + 1}${start.slice(4)}`;
  return days > 330 && next <= end ? next : start;
}

/** 今週末（土日）の範囲。今日が土日なら今日〜日曜。 */
export function weekendRange(today = todayJST()): [string, string] {
  const dow = new Date(today + 'T00:00:00Z').getUTCDay(); // 0=日
  if (dow === 0) return [today, today];
  if (dow === 6) return [today, addDays(today, 1)];
  return [addDays(today, 6 - dow), addDays(today, 7 - dow)];
}

const WD = ['日', '月', '火', '水', '木', '金', '土'];
export function fmtDate(date: string) {
  const d = new Date(date + 'T00:00:00Z');
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${WD[d.getUTCDay()]})`;
}
export function fmtRange(start: string, end: string) {
  const y = start.slice(0, 4);
  const head = `${y}年 ${fmtDate(start)}`;
  return start === end ? head : `${head}〜${fmtDate(end)}`;
}

/** 終了したイベントか（最終日の翌日・日本時間0時から） */
export function isEnded(end: string, today = todayJST()) {
  return end < today;
}

export function isOngoing(start: string, end: string, today = todayJST()) {
  return start <= today && today <= end;
}
