/**
 * イベナウのバージョン（運営者の依頼 2026-12：更新のたびに上げ、報告の最後と管理画面の「EVENOW 管理」の横に出す）。
 * 書き方：年.月.日.その日の何回目（例 2026.12.13.1）。本番では Vercel のコミットの先頭7文字も添える。
 */
export const APP_VERSION = '2026.12.13.1';
export const BUILD_SHA = (process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ?? '').slice(0, 7); // Vercel が自動で入れる値（画面の側でも読めるもの）
