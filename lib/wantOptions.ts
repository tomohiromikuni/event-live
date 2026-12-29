import { checkNote } from './noticeOptions';

/** 「ほかに何が知りたいですか？」の選択肢（運営者の判断 2026-12-28・モックで決定）。鍵は保存する値なので変えない */
export const WANTS = {
  shop: '🍔 売店の列', stall: '🍢 屋台の列', gate: '🚪 入場の列', goods: '🛍️ グッズ売り場の列', pray: '⛩️ 参拝の列', view: '🎆 見やすい場所',
  home: '🚶 帰り道の混雑', station: '🚉 帰りの駅の混雑', locker: '🔐 コインロッカー', rest: '🪑 休憩できる場所', trash: '🗑️ ゴミ箱の場所', smoke: '🚬 喫煙所', nurse: '🍼 授乳室',
  sale: '🎫 グッズの販売時間・整理券', seat: '👀 席からの見え方', end: '⏰ 終わる時間', exit: '🚶 退場にかかる時間', reentry: '🔁 再入場できるか', charm: '📿 御朱印・お守りの列', quiet: '🕒 空いている時間', other: '✏️ その他',
} as const;
export type Want = keyof typeof WANTS;

/**
 * そのイベントで聞く選択肢（7つまで・画面ではこのあとに「その他」＝書き込み欄が付く）：ライブ／試合／展示場などの催し／花火／初詣など／そのほかの屋外。
 * もうページで見られるもの（入場・グッズ・参拝の列、ロッカー、トイレ、駐車場）は聞かない（運営者の依頼 2026-12-29）
 */
export function wantsFor(e: { name: string; big: boolean; live?: boolean; sports?: boolean }): Want[] {
  if (/花火/.test(e.name)) return ['view', 'exit', 'station', 'stall', 'rest', 'trash', 'nurse'];
  if (e.sports) return ['seat', 'shop', 'reentry', 'exit', 'station', 'smoke', 'nurse'];
  if (e.live) return ['sale', 'seat', 'end', 'exit', 'station', 'shop', 'reentry'];
  if (e.big) return ['shop', 'reentry', 'rest', 'locker', 'station', 'smoke', 'nurse'];
  if (/初詣|元旦|歳旦|除夜|十日えびす|節分|例大祭|参拝|神社|大社|神宮|八幡宮|天満宮|大師/.test(e.name)) return ['charm', 'quiet', 'stall', 'station', 'rest', 'trash', 'nurse'];
  return ['quiet', 'stall', 'home', 'station', 'rest', 'trash', 'nurse'];
}

export const cleanPicks = (v: unknown): Want[] => (Array.isArray(v) ? [...new Set(v.filter((x): x is Want => typeof x === 'string' && Object.hasOwn(WANTS, x)))] : []);
export { checkNote };
