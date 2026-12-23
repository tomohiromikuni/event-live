/**
 * 「Google に登録をお願いするページ」の順番（運営者の指摘 2026-12：年越しまで続くイルミネーションばかりが先に出ていた）。
 * 期間だけでは年越しの行事と見分けられないため、名前で決める。
 * 1＝初詣・カウントダウンなど年越しの行事 / 2＝これから始まるもの / 3＝もう始まっているもの / null＝出さない（12/20〜1/10のクリスマス・イルミネーション）
 */
export const NY_NAME_RE = /(初詣|初もうで|元朝|初日の出|歳旦|除夜|二年まいり|二年参り|元旦|元日|正月|新春|三が日|年越|年末年始|カウントダウン|COUNT ?DOWN|大晦日|New ?Year|RADIO CRAZY|十日.{0,3}(?:戎|えびす|ゑびす|恵比須)|初(?:えびす|ゑびす|戎))/i;
export const XMAS_NAME_RE = /(クリスマス|Christmas|X'?mas|イルミ|ライトアップ|ドリミネーション|ルミナリエ|光の祭典)/i;

export function indexRank(e: { name: string; start_date: string }, today: string, yearEnd: [string, string]): 1 | 2 | 3 | null {
  if (NY_NAME_RE.test(e.name)) return 1;
  if (today >= yearEnd[0] && today <= yearEnd[1] && XMAS_NAME_RE.test(e.name)) return null;
  return e.start_date >= today ? 2 : 3;
}
