import type { Floor, FloorToilet } from './venueFloor';

/**
 * 国立競技場（MUFGスタジアム・運営者の依頼 2026-12-26）：公式サイトのフロアマップで、1階・2階・4階のトイレを1つずつ読んだ（35か所）。
 * - となり合う男性用・女性用・共用・車いす用は1か所に、離れている所は男女を別に数える
 * - 入れていないもの：3階（公式：売店エリアは改修中で使えない。フロアマップも無い）、5階 空の杜（試合の日の客席の階ではない）、VIP の中
 * - おむつ替え台はトイレではなくベビーケアルームにある（公式）。使えるかは催しごとにちがうので、図に場所だけ書いて印は付けない
 * - 場外の3か所（北西・東・南東）は入場ゲートの外の公衆トイレ（7時〜21時・公式）
 * - 図は簡単な線で描き直した（向きは公式と同じ＝上が青山門（東側）・左が千駄ケ谷門（北側））。緯度経度は目安
 */
/** ピッチの真ん中（図の上）と、公式の図→館内図の大きさ */
export const KK = { x: 485, y: 398, k: 0.72 };
const CX = 763, CY = 592; // 公式の図のピッチの真ん中
/** 公式の図の点 → 館内図の点 */
export const kk = (px: number, py: number): [number, number] => [KK.x + (px - CX) * KK.k, KK.y + (py - CY) * KK.k];
const geo = (px: number, py: number) => {
  const l = (CX - px) * 0.286, u = (CY - py) * 0.286; // m（左＝北北東の方向、上＝東南東の方向）
  return { lat: Number((35.67777 + (0.92 * l - 0.39 * u) / 111000).toFixed(6)), lng: Number((139.71471 + (0.39 * l + 0.92 * u) / 90500).toFixed(6)) };
};
type O = { only?: 'f' | 'm'; wc?: boolean; side?: FloorToilet['side'] };
const make = (key: string, floor: number, px: number, py: number, name: string, en: string, short: string, shortEn: string, o: O): FloorToilet => {
  const [x, y] = kk(px, py), ja = o.only === 'f' ? '女性用' : '男性用';
  return { ext: `floor:kokuritsu:${key}`, floor, name: `${name}の${o.only ? ja : ''}トイレ`, en: o.only ? `${en} (${o.only === 'f' ? "women's" : "men's"})` : en,
    short: o.only ? `${short}（${ja[0]}）` : short, shortEn: o.only ? `${shortEn} (${o.only === 'f' ? 'W' : 'M'})` : shortEn,
    ...geo(px, py), approx: true, inside: true, wc: o.wc, x: Math.round(x), y: Math.round(y), side: o.side };
};
/** 座席のブロックの番号で場所を表す */
const b = (floor: number, block: string, px: number, py: number, o: O = {}) => make(`${floor}-${block}`, floor, px, py, `${floor}階 ${block}ブロック近く`, `${floor}F, near block ${block.replace('・', '–')}`, block, block.replace('・', '–'), o);

const toilets: FloorToilet[] = [
  // 1階
  b(1, '136', 500, 256, { wc: true, side: 'up' }), b(1, '134', 582, 240, { only: 'm', side: 'up' }), b(1, '128', 943, 240, { only: 'm', side: 'up' }), b(1, '126', 1028, 256, { wc: true, side: 'up' }),
  b(1, '140', 322, 422, { side: 'left' }), b(1, '145', 322, 758, { wc: true, side: 'right' }), b(1, '122', 1202, 430, { wc: true, side: 'left' }), b(1, '117', 1200, 754, { side: 'right' }),
  b(1, '103', 495, 916, { wc: true }), b(1, '105', 582, 940, { only: 'm' }), b(1, '111', 943, 940, { only: 'm' }), b(1, '113', 1028, 914, { wc: true }),
  make('out-e', 1, 762, 142, '1階 場外・東（青山門の横）', '1F, outside the gates, east (by Aoyama Gate)', '場外・東', 'Outside E', { wc: true, side: 'right' }),
  make('out-nw', 1, 262, 758, '1階 場外・北西（千駄ケ谷門と B1ゲートの間）', '1F, outside the gates, north-west', '場外・北西', 'Outside NW', { wc: true, side: 'left' }),
  make('out-se', 1, 1270, 424, '1階 場外・南東（外苑門と F1ゲートの間）', '1F, outside the gates, south-east', '場外・南東', 'Outside SE', { wc: true, side: 'right' }),
  // 2階
  b(2, '244', 430, 290, { wc: true, side: 'up' }), b(2, '231', 1096, 290, { wc: true, side: 'up' }), b(2, '250', 267, 497, { only: 'm', side: 'left' }), b(2, '254', 267, 692, { only: 'f', side: 'left' }),
  b(2, '225', 1259, 497, { only: 'm', side: 'right' }), b(2, '221', 1259, 692, { only: 'f', side: 'right' }), b(2, '259', 410, 893), b(2, '215', 1116, 893),
  // 4階（3層スタンド）
  b(4, '339', 710, 204, { only: 'm', side: 'up' }), b(4, '337・338', 787, 204, { only: 'f', side: 'up' }), b(4, '345', 382, 306, { side: 'up' }), b(4, '331', 1144, 306, { side: 'up' }),
  b(4, '351', 258, 512, { wc: true, side: 'left' }), b(4, '354', 258, 680, { wc: true, side: 'left' }), b(4, '325', 1271, 512, { only: 'm', wc: true, side: 'right' }), b(4, '322', 1262, 680, { only: 'f', wc: true, side: 'right' }),
  b(4, '302', 384, 881), b(4, '316', 1140, 884), b(4, '308・309', 735, 985, { only: 'f' }), b(4, '310', 812, 985, { only: 'm' }),
];

const PAGE = 'https://jns-e.com/map/';
export const KOKURITSU: Floor = {
  key: 'kokuritsu', venue: '国立競技場', en: 'National Stadium (MUFG Stadium)', prefecture: '東京都',
  src: PAGE, guide: PAGE, checked: '2026-12-26', w: 970, h: 760, levels: [1, 2, 4], toilets,
};
