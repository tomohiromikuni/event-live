import type { Floor, FloorToilet } from './venueFloor';

/**
 * 日産スタジアム（運営者の依頼 2026-12-26）：公式サイトの各階案内図で、どの階のどこにあるかを1つずつ読んだ（35か所）。
 * - 4階・5階は男子と女子がとなり合う所を1か所に、離れている所（4階メイン側・6階の全部）は男女を別に数える
 * - 7階（2階席の入口）にはトイレが無い（公式：下の階へ）
 * - おむつ替え台は「男性用・女性用ともにすべてのトイレに設置」（公式のよくある質問）
 * - 多目的トイレは「4・5階に28か所」とだけ書かれていて、図に場所が無いので印は付けない（ページの公式情報に書く）
 * - 図は簡単な線で描き直した（向きは公式と同じ＝上が東ゲート・左が北ゲート）。緯度経度は地図データの外形に合わせた目安
 */
/** ピッチの真ん中（図の上）と、公式の図→館内図の大きさ */
export const NS = { x: 465, y: 372, k: 1.6 };
const geo = (x: number, y: number) => {
  const r = x * 0.54, u = -y * 0.54; // m（右＝南東の方向、上＝北東の方向）
  return { lat: Number((35.51 + (-0.77 * r + 0.64 * u) / 111000).toFixed(6)), lng: Number((139.606 + (35 + 0.64 * r + 0.77 * u) / 90600).toFixed(6)) };
};
type Side = FloorToilet['side'];
/** dx, dy＝ピッチの真ん中からの場所（公式の図の点）。only＝男子だけ・女子だけの所 */
const ns = (key: string, floor: number, dx: number, dy: number, place: string, placeEn: string, short: string, shortEn: string, side: Side, only?: 'f' | 'm'): FloorToilet => ({
  ext: `floor:nissan:${floor}-${key}`, floor,
  name: `${floor}階 ${place}の${only === 'f' ? '女子' : only === 'm' ? '男子' : ''}トイレ`, en: `${floor}F, ${placeEn}${only === 'f' ? " (women's)" : only === 'm' ? " (men's)" : ''}`,
  short: only ? `${short}（${only === 'f' ? '女子' : '男子'}）` : short, shortEn: only ? `${shortEn} (${only === 'f' ? 'W' : 'M'})` : shortEn,
  ...geo(dx, dy), approx: true, baby: true, inside: true, x: NS.x + dx * NS.k, y: NS.y + dy * NS.k, side });
const at = (n: string) => [`${n}ブロック近く`, `near block ${n}`, n, n] as const;

const toilets: FloorToilet[] = [
  // 4階（ゲートを入った階）
  ns('e16', 4, -109, -167, ...at('E16'), 'up'), ns('e14', 4, 0, -167, 'E13・E14ブロック近く', 'near blocks E13–E14', 'E13・E14', 'E13–E14', 'up'), ns('e11', 4, 109, -167, ...at('E11'), 'up'),
  ns('n11', 4, -190, -102, ...at('N11'), 'left'), ns('n16', 4, -190, 102, ...at('N16'), 'left'), ns('s16', 4, 190, -102, ...at('S16'), 'right'), ns('s11', 4, 190, 102, ...at('S11'), 'right'),
  ns('w11m', 4, -118, 166, ...at('W11'), undefined, 'm'), ns('w12f', 4, -66, 166, ...at('W12'), undefined, 'f'), ns('w15f', 4, 66, 166, ...at('W15'), undefined, 'f'), ns('w16m', 4, 118, 166, ...at('W16'), undefined, 'm'),
  // 5階（1階席のいちばん後ろの出入口）
  ns('e16', 5, -138, -170, ...at('E16'), 'up'), ns('e11', 5, 138, -170, ...at('E11'), 'up'), ns('n11', 5, -187, -128, ...at('N11'), 'left'), ns('s16', 5, 187, -128, ...at('S16'), 'right'),
  ns('n16', 5, -187, 128, ...at('N16'), 'left'), ns('s11', 5, 187, 128, ...at('S11'), 'right'), ns('w11', 5, -138, 170, ...at('W11'), undefined), ns('w16', 5, 138, 170, ...at('W16'), undefined),
  // 6階（2階席の下の階。男子と女子が別の場所）
  ns('en-m', 6, -136, -170, 'バックスタンド北側', 'back stand, north', 'バック北', 'Back N', 'up', 'm'), ns('en-f', 6, -78, -170, 'バックスタンド北側', 'back stand, north', 'バック北', 'Back N', 'up', 'f'),
  ns('es-f', 6, 78, -170, 'バックスタンド南側', 'back stand, south', 'バック南', 'Back S', 'up', 'f'), ns('es-m', 6, 136, -170, 'バックスタンド南側', 'back stand, south', 'バック南', 'Back S', 'up', 'm'),
  ns('ne-m', 6, -184, -132, '北サイド東寄り', 'north side, east end', '北・東寄り', 'North E', 'left', 'm'), ns('ne-f', 6, -211, -81, '北サイド東寄り', 'north side, east end', '北・東寄り', 'North E', undefined, 'f'),
  ns('nw-f', 6, -211, 81, '北サイド西寄り', 'north side, west end', '北・西寄り', 'North W', undefined, 'f'), ns('nw-m', 6, -184, 132, '北サイド西寄り', 'north side, west end', '北・西寄り', 'North W', 'left', 'm'),
  ns('se-m', 6, 184, -132, '南サイド東寄り', 'south side, east end', '南・東寄り', 'South E', 'right', 'm'), ns('se-f', 6, 211, -81, '南サイド東寄り', 'south side, east end', '南・東寄り', 'South E', undefined, 'f'),
  ns('sw-f', 6, 211, 81, '南サイド西寄り', 'south side, west end', '南・西寄り', 'South W', undefined, 'f'), ns('sw-m', 6, 184, 132, '南サイド西寄り', 'south side, west end', '南・西寄り', 'South W', 'right', 'm'),
  ns('wn-m', 6, -136, 170, 'メインスタンド北側', 'main stand, north', 'メイン北', 'Main N', undefined, 'm'), ns('wn-f', 6, -78, 170, 'メインスタンド北側', 'main stand, north', 'メイン北', 'Main N', undefined, 'f'),
  ns('ws-f', 6, 78, 170, 'メインスタンド南側', 'main stand, south', 'メイン南', 'Main S', undefined, 'f'), ns('ws-m', 6, 136, 170, 'メインスタンド南側', 'main stand, south', 'メイン南', 'Main S', undefined, 'm'),
];

const PAGE = 'https://www.nissan-stadium.jp/floor/floor.php';
export const NISSAN: Floor = {
  key: 'nissan', venue: '日産スタジアム', en: 'Nissan Stadium', prefecture: '神奈川県',
  src: PAGE, guide: PAGE, checked: '2026-12-26', w: 930, h: 765, levels: [4, 5, 6], toilets,
};
