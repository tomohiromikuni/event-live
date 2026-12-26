import type { Floor, FloorToilet } from './venueFloor';

/**
 * 札幌ドーム（大和ハウス プレミストドーム・運営者の依頼 2026-12-26）：公式サイトのフロアマップで、各階のどこにあるか・設備を1つずつ読んだ（21か所）。
 * - 公式の図は斜めから見た立体の絵なので、真上から見た簡単な丸の図に描き直した（向きは公式と同じ＝上が東・左が北）。場所は通路の番号に合わせた
 * - 入れていないもの：2階テラスの女性用（公式：4月ごろ〜11月ごろだけ設置・冬は撤去。春になったら足す）、
 *   1階 総合案内の奥（催しのある日に使えるか公式の図では分からない）、4階スイートシート（専用チケットの人だけ）
 * - 緯度経度は地図データのドームの外形（平らな辺＝東側）に合わせた目安
 */
/** ドームの真ん中（図の上） */
export const SD = { x: 485, y: 385 };
const geo = (x: number, y: number) => {
  const r = x * 0.335, u = -y * 0.335; // m（右＝南西の方向、上＝南東の方向）
  return { lat: Number((43.01513 + (-0.81 * r - 0.59 * u) / 111000).toFixed(6)), lng: Number((141.40972 + (-0.59 * r + 0.81 * u) / 81400).toFixed(6)) };
};
const sd = (key: string, floor: number, x: number, y: number, name: string, en: string, short: string, shortEn: string, o: Partial<FloorToilet> = {}): FloorToilet => (
  { ext: `floor:sapporo:${key}`, floor, name, en, short, shortEn, ...geo(x, y), approx: true, inside: true, x: SD.x + x, y: SD.y + y, ...o });
const U = { side: 'up' } as const, L = { side: 'left' } as const, R = { side: 'right' } as const;
const M = { wc: true, wcSide: 'm', baby: true } as const, F = { wc: true, wcSide: 'f', baby: true } as const, A = { wc: true, baby: true } as const;
const toilets: FloorToilet[] = [
  sd('100', 1, -136, -318, '1階 100通路側のトイレ', '1F, near aisle 100', '100通路側', 'Aisle 100', { baby: true, ...U }),
  sd('110', 1, 136, -318, '1階 110通路側のトイレ', '1F, near aisle 110', '110通路側', 'Aisle 110', { baby: true, ...U }),
  sd('10', 1, 303, -60, '1階 10通路側のトイレ', '1F, near aisle 10', '10通路側', 'Aisle 10', U),
  sd('31', 1, 250, 176, '1階 31通路側のトイレ', '1F, near aisle 31', '31通路側', 'Aisle 31', { ...M, ...U }),
  sd('41', 1, 150, 266, '1階 41通路側のトイレ', '1F, near aisle 41', '41通路側', 'Aisle 41', { ...F, ...U }),
  sd('51', 1, -150, 266, '1階 51通路側のトイレ', '1F, near aisle 51', '51通路側', 'Aisle 51', { ...F, ...U }),
  sd('61', 1, -250, 176, '1階 61通路側のトイレ', '1F, near aisle 61', '61通路側', 'Aisle 61', { ...M, ...U }),
  sd('80', 1, -303, -60, '1階 80通路側のトイレ', '1F, near aisle 80', '80通路側', 'Aisle 80', U),
  sd('n1', 1, -420, 212, '1階 北ゲート1横のトイレ', '1F, by North Gate 1', '北ゲート1横', 'North Gate 1', { ...A, os: true }),
  sd('w3', 1, -122, 405, '1階 西ゲート3横のトイレ（南北連絡通路から）', '1F, by West Gate 3 (from the connecting corridor)', '西ゲート3横', 'West Gate 3', { wc: true, ...L }),
  sd('w1', 1, 122, 405, '1階 西ゲート1横のトイレ（南北連絡通路から）', '1F, by West Gate 1 (from the connecting corridor)', '西ゲート1横', 'West Gate 1', { ...A, ...R }),
  sd('2ne', 2, -219, -240, '2階 北東のトイレ', '2F, north-east', '北東', 'North-east', { ...A, ...U }),
  sd('2se', 2, 219, -240, '2階 南東のトイレ', '2F, south-east', '南東', 'South-east', { ...A, ...U }),
  sd('2nw', 2, -160, 292, '2階 北西のトイレ（男女兼用だけ）', '2F, north-west (unisex only)', '北西（男女兼用）', 'North-west (unisex)', { ...A, os: true }),
  sd('2sw', 2, 160, 292, '2階 南西のトイレ（男女兼用だけ）', '2F, south-west (unisex only)', '南西（男女兼用）', 'South-west (unisex)', A),
  sd('3n', 3, -110, -296, '3階 ファミリーシート横（北側）のトイレ', '3F, by the family seats (north)', '北側', 'North', A),
  sd('3s', 3, 110, -296, '3階 ファミリーシート横（南側）のトイレ', '3F, by the family seats (south)', '南側', 'South', A),
  sd('b2n', -2, -110, -290, '地下2階 インターセクション北側のトイレ（男女兼用だけ）', 'B2F, intersection north (unisex only)', '北側（男女兼用）', 'North (unisex)', { wc: true }),
  sd('b2s', -2, 125, -290, '地下2階 インターセクション南側のトイレ', 'B2F, intersection south', '南側', 'South', A),
  sd('b2bn', -2, -225, 130, '地下2階 ブルペン横（北側）のトイレ', 'B2F, by the bullpen (north)', 'ブルペン横（北）', 'Bullpen N', {}),
  sd('b2bs', -2, 225, 130, '地下2階 ブルペン横（南側）のトイレ', 'B2F, by the bullpen (south)', 'ブルペン横（南）', 'Bullpen S', {}),
];

const PAGE = 'https://www.sapporo-dome.co.jp/guide/';
export const SAPPORO: Floor = {
  key: 'sapporo', venue: 'プレミストドーム', title: '札幌ドーム', en: 'Sapporo Dome', prefecture: '北海道',
  src: PAGE, guide: PAGE, checked: '2026-12-26', w: 970, h: 935, levels: [1, 2, 3, -2], toilets,
};
