/**
 * データベース（Neon）を休ませる回か（2026-12：無料枠の計算時間を使い切ってサイトが止まり、使った分だけの Launch に上げたため）。
 * 夜中（日本時間0〜6時）の重い処理は前から30分に1回だけなので、残りの回（毎時15分・45分ごろ）はデータベースに触らずに終える。
 * 年末年始（12/29〜1/3）は夜中も人が動くので休まない。
 */
export function tickRests(now = Date.now()): boolean {
  const jst = new Date(now + 9 * 3600_000).toISOString();
  const md = jst.slice(5, 10), hour = Number(jst.slice(11, 13)), min = Number(jst.slice(14, 16));
  if (md >= '12-29' || md <= '01-03') return false;
  return hour < 6 && min % 30 >= 15;
}
