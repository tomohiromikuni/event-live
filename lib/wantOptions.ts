import { checkNote } from './noticeOptions';

/** 「ほかに何が知りたいですか？」の選択肢（運営者の判断 2026-12-28・モックで決定）。鍵は保存する値なので変えない */
export const WANTS = {
  shop: '🍔 売店の列', stall: '🍢 屋台の列', gate: '🚪 入場の列', goods: '🛍️ グッズ売り場の列', pray: '⛩️ 参拝の列', view: '🎆 見やすい場所',
  home: '🚶 帰り道の混雑', station: '🚉 帰りの駅の混雑', locker: '🔐 コインロッカー', rest: '🪑 休憩できる場所', trash: '🗑️ ゴミ箱の場所', smoke: '🚬 喫煙所', nurse: '🍼 授乳室', other: '✏️ その他',
} as const;
export type Want = keyof typeof WANTS;

/** そのイベントで聞く選択肢（7つまで・画面ではこのあとに「その他」＝書き込み欄が付く）：会場の中の催し／初詣など／花火／そのほかの屋外 */
export function wantsFor(e: { name: string; big: boolean }): Want[] {
  if (/花火/.test(e.name)) return ['view', 'stall', 'home', 'station', 'rest', 'trash', 'nurse'];
  if (e.big) return ['shop', 'gate', 'goods', 'station', 'locker', 'smoke', 'nurse'];
  if (/初詣|元旦|歳旦|除夜|十日えびす|節分|例大祭|参拝|神社|大社|神宮|八幡宮|天満宮|大師/.test(e.name)) return ['pray', 'stall', 'home', 'station', 'rest', 'smoke', 'nurse'];
  return ['stall', 'gate', 'home', 'station', 'rest', 'trash', 'nurse'];
}

export const cleanPicks = (v: unknown): Want[] => (Array.isArray(v) ? [...new Set(v.filter((x): x is Want => typeof x === 'string' && Object.hasOwn(WANTS, x)))] : []);
export { checkNote };
