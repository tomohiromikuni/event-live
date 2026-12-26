import type { Floor, FloorToilet } from './venueFloor';

/**
 * インテックス大阪（運営者の依頼 2026-12-26）：公式サイトのトイレの案内図で、どの建物のどの辺り・何階にあるかを数えた（全28か所）。
 * - ix, iy＝案内図の上の場所。IX で館内図の大きさに直す。図は四角だけで描く（components/VenueFloor.tsx の Intex）
 * - 緯度経度は、1〜6号館・インテックスプラザの建物の位置（地図データ）と合わせて計算（ずれは5m以内。2階・3階は公式の図が別の場所に描かれているため、だいたい）
 * - 公式の図に名前の無いトイレなので、「2号館の中（西）」のように場所だけを書く（運営者の指示：名前が分からないときは付けない）
 * - 青い星（ベビーチェア）はおむつ替え台ではないので書かない。桃色の星（ベビーシート）は女子トイレの中のおむつ替え台
 */
const K = 1.15;
export const IX = { x: (v: number) => (v - 232) * K, y: (v: number) => (v - 478) * K };
const geo = (x: number, y: number) => {
  const a = x - 760, b = y - 820;
  return { lat: Number((34.637 + (0.0863 * a - 0.4043 * b + 34.1) / 111000).toFixed(6)), lng: Number((135.42 + (0.4676 * a + 0.0726 * b - 1.4) / 91330).toFixed(6)) };
};
/** 2階・3階の図を、1階の建物の上に重ねる */
export const IX_C2 = (x: number, y: number): [number, number] => [380 + (x - 67) * 0.488, 772 - (662 - y) * 0.44];
export const IX_62 = (x: number, y: number): [number, number] => [1285 - (1695 - x) * 0.85, 820 + (y - 818) * 0.8];
export const IX_63 = (x: number, y: number): [number, number] => [x - 715, 545 + (y - 586) * 1.18];

type At = [number, number];
const ix = (key: string, floor: number, [x, y]: At, name: string, en: string, short: string, shortEn: string, o: Partial<FloorToilet> = {}): FloorToilet => (
  { ext: `floor:intex:${key}`, floor, name, en, short, shortEn, ...geo(x, y), approx: true, inside: true, x: IX.x(x), y: IX.y(y), ...o });
/** 多目的トイレ（車いす・オストメイト・ベビーシート）あり */
const M = { wc: true, os: true, baby: true } as const;
const U = { side: 'up' } as const, L = { side: 'left' } as const, R = { side: 'right' } as const;
const toilets: FloorToilet[] = [
  ix('1', 1, [298, 902], '1号館のトイレ', 'Hall 1', '1号館', 'Hall 1', M),
  ix('2ow', 1, [510, 880], '2号館前 広場側（西）のトイレ', 'By Hall 2, plaza side (west)', '広場側・西', 'Plaza W', { ...M, ...U }),
  ix('2iw', 1, [510, 916], '2号館の中（西）のトイレ', 'Inside Hall 2 (west)', '2号館 西', 'Hall 2 W', M),
  ix('2oe', 1, [668, 880], '2号館前 広場側（東）のトイレ', 'By Hall 2, plaza side (east)', '広場側・東', 'Plaza E', { ...M, ...U }),
  ix('2ie', 1, [664, 916], '2号館の中（東）のトイレ', 'Inside Hall 2 (east)', '2号館 東', 'Hall 2 E', M),
  ix('3', 1, [800, 853], '3号館のトイレ', 'Hall 3', '3号館', 'Hall 3', { ...M, ...R }),
  ix('4iw', 1, [784, 724], '4号館の中（西）のトイレ', 'Inside Hall 4 (west)', '4号館 西', 'Hall 4 W', { ...M, ...U }),
  ix('4ie', 1, [930, 726], '4号館の中（東）のトイレ', 'Inside Hall 4 (east)', '4号館 東', 'Hall 4 E', { ...M, ...U }),
  ix('4o', 1, [775, 761], '4号館前 広場側のトイレ', 'By Hall 4, plaza side', '4号館前\n広場側', 'By Hall 4\nplaza', { ...M, ...L }),
  ix('5b', 1, [493, 716], '5号館Bゾーンのトイレ', 'Hall 5, zone B', '5号館B', 'Hall 5 B', U),
  ix('5a', 1, [658, 716], '5号館Aゾーンのトイレ', 'Hall 5, zone A', '5号館A', 'Hall 5 A', { ...M, ...U }),
  ix('c1', 1, [425, 605], 'センタービル1階のトイレ', 'Center Building 1F', 'センター\nビル', 'Center\nBldg', { ...M, ...L }),
  ix('6w', 1, [972, 858], '6号館の手前の女性トイレ（多目的あり）', "By Hall 6 entrance, women's (with multi-purpose)", '女性・多目的', "Women's /\naccessible", { ...M }),
  ix('6bn', 1, [1079, 568], '6号館Bゾーン 奥（北）のトイレ', 'Hall 6 zone B, far end (north)', '6号館B 奥', 'Hall 6 B far', { ...M, ...R }),
  ix('6bs', 1, [1056, 760], '6号館Bゾーン 通路側のトイレ', 'Hall 6 zone B, corridor side', '6号館B 通路側', 'Hall 6 B corridor', { ...M, ...U }),
  ix('6m', 1, [1080, 798], '6号館1階 通路の男性トイレ', "Hall 6 1F, corridor (men's)", '男性', "Men's", R),
  ix('6f', 1, [1080, 841], '6号館1階 通路の女性トイレ', "Hall 6 1F, corridor (women's)", '女性', "Women's", R),
  ix('6an', 1, [1056, 878], '6号館Aゾーン 通路側のトイレ', 'Hall 6 zone A, corridor side', '6号館A 通路側', 'Hall 6 A corridor', M),
  ix('6as', 1, [1079, 1068], '6号館Aゾーン 奥（南）のトイレ', 'Hall 6 zone A, far end (south)', '6号館A 奥', 'Hall 6 A far', { ...M, ...R }),
  ix('c2', 2, IX_C2(172, 293), 'センタービル2階のトイレ', 'Center Building 2F', 'センター\nビル', 'Center\nBldg', { ...M, ...L }),
  ix('5hm', 2, IX_C2(441, 80), '5号館2階 国際会議ホール横の男性トイレ', "Hall 5 2F, by the International Conference Hall (men's)", '男性', "Men's", R),
  ix('5hf', 2, IX_C2(441, 144), '5号館2階 国際会議ホール横の女性トイレ', "Hall 5 2F, by the International Conference Hall (women's)", '女性', "Women's", R),
  ix('5ab', 2, IX_C2(325, 371), '5号館2階 会議室A・B横のトイレ', 'Hall 5 2F, by meeting rooms A/B', '会議室A・B横', 'By rooms A/B'),
  ix('62', 2, IX_62(1617, 857), '6号館2階 会議室F横のトイレ', 'Hall 6 2F, by meeting room F', '会議室F横', 'By room F'),
  ix('dn', 3, IX_63(1829, 599), '6号館Dゾーン 奥（北）のトイレ', 'Hall 6 zone D, far end (north)', '6号館D 奥', 'Hall 6 D far', { wc: true, ...R }),
  ix('ds', 3, IX_63(1878, 769), '6号館Dゾーン 通路側のトイレ', 'Hall 6 zone D, corridor side', '6号館D 通路側', 'Hall 6 D corridor', { wc: true, baby: true, babyW: true, ...U }),
  ix('cn', 3, IX_63(1884, 864), '6号館Cゾーン 通路側のトイレ', 'Hall 6 zone C, corridor side', '6号館C 通路側', 'Hall 6 C corridor', { baby: true, babyW: true }),
  ix('cs', 3, IX_63(1829, 1034), '6号館Cゾーン 奥（南）のトイレ', 'Hall 6 zone C, far end (south)', '6号館C 奥', 'Hall 6 C far', { wc: true, ...R }),
];

const PAGE = 'https://www.intex-osaka.com/jp/facilities/toilet/';
export const INTEX: Floor = {
  key: 'intex', venue: 'インテックス大阪', en: 'INTEX Osaka', prefecture: '大阪府',
  src: PAGE, guide: PAGE, checked: '2026-12-26', w: 1235, h: 725, levels: [1, 2, 3], toilets,
};
