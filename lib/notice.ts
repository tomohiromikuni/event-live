/**
 * 公式の大事なお知らせ（events.notice）：「／」で区切った最大3つ（運営者の依頼 2026-12）。
 * 長すぎるものは途中で切らず、その1つごと外す（意味が変わるため）。
 */
export const noticeItems = (s?: string | null): string[] => (s ?? '').split('／').map((x) => x.replace(/\s+/g, ' ').trim().replace(/。$/, '')).filter(Boolean);
export const cleanNotice = (s: string): string => noticeItems(s).filter((x) => x.length <= 60).slice(0, 3).join('／');
