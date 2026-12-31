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
 * 年の読み違いを直す（2026-12：「12/25〜2/3」を 2025-12-25〜2027-02-03 と読み、1年以上の期間・去年の年がタイトルに出ていた）。
 * ①開始日：期間が330日を超え、開始日を1年後にすると期間が100日以内になるなら、開始日を1年後に
 *   （本当に1年以上続く催し＝「2025-10-10〜2027-02-28」のアート展などは、1年ずらしても100日を超えるので直さない）
 * ②終了日：終了日が開始日より前で、終了日を1年後にすると期間が100日以内になるなら、終了日を1年後に（「12/31〜1/3」の終了を同じ年に読んだもの）
 */
export function fixYearSlip(start: string | null, end: string | null): { start: string | null; end: string | null } {
  const ok = (d: string | null): d is string => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d);
  if (!ok(start) || !ok(end)) return { start, end };
  const days = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86_400_000;
  const plus1 = (d: string) => `${Number(d.slice(0, 4)) + 1}${d.slice(4)}`;
  if (days(start, end) > 330 && plus1(start) <= end && days(plus1(start), end) <= 100) return { start: plus1(start), end };
  if (end < start && plus1(end) >= start && days(start, plus1(end)) <= 100) return { start, end: plus1(end) };
  return { start, end };
}

/** 名前が初詣のもの（ツアー・花火・ライブなど、その日だけの催しは除く） */
const HATSU = /初詣|初もうで|初参り|二年(参|まい)り|年越し?参り|元朝参り/, HATSU_NOT = /ツアー|花火|ライブ|LIVE|マラソン|ウォーク|クルーズ|バス旅|列車|カウントダウン/i;
/** 初詣は三が日まで出す（運営者の依頼 2027-01-01：公式のページの「12/31」「1/1 0:00」だけを読んで、三が日の途中で終わっていた）。終わりの日を返す */
export function hatsumodeEnd(name: string, start: string, end: string): string {
  const ok = /^\d{4}-\d{2}-\d{2}$/;
  if (!ok.test(start) || !ok.test(end) || !HATSU.test(name) || HATSU_NOT.test(name)) return end;
  const y = end.slice(5) >= '12-31' ? Number(end.slice(0, 4)) + 1 : Number(end.slice(0, 4)), d3 = `${y}-01-03`;
  return end >= `${y - 1}-12-31` && end < d3 ? d3 : end;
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
