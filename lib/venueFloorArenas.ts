import type { Floor, FloorToilet } from './venueFloor';

/**
 * 有名な会場の館内図をまとめて（運営者の依頼 2026-12-26「有名所をまずやれるやつ全部やる」）。
 * バンテリンドーム ナゴヤ・横浜アリーナ・Kアリーナ横浜・大阪城ホール・エスコンフィールド・味の素スタジアム。
 * - 会場の公式サイトのフロアマップ（2026-12-26 に確認）で、どの階のどこにあるかを1つずつ読んだ。位置と印の有無という事実だけを使い、図は簡単な線で描き直した
 * - 公式に名前が無いので、名前は作らず「45通路の近く」のように場所だけを書く（運営者の指示）
 * - 緯度経度は、会場の真ん中の位置と図の向きから計算した目安（館内図の外には出さない）
 */
type Side = FloorToilet['side'];
type Opt = Partial<Pick<FloorToilet, 'wc' | 'os' | 'baby' | 'babyW'>> & { only?: 'f' | 'm'; /** 多目的トイレだけの所 */ multi?: true; side?: Side; short?: string; shortEn?: string };
/** 階ごとの合わせ方：公式の図の (ox, oy) を、館内図の真ん中 (cx, cy) に置いて k 倍 */
export type Fit = { ox: number; oy: number; k: number; /** この階だけ、館内図の1が何mかがちがうとき */ m?: number };
type Venue = { key: string; cx: number; cy: number; lat: number; lng: number; /** 館内図の1が何mか */ m: number; /** 図の上の方角（北＝0・東＝90） */ up: number; fit: Record<number, Fit> };

export const ARENA: Record<'vantelin' | 'yokoari' | 'karena' | 'osakajo' | 'escon' | 'ajinomoto' | 'bigsight', Venue> = {
  vantelin: { key: 'vantelin', cx: 465, cy: 420, lat: 35.185955, lng: 136.947395, m: 0.377, up: 105, fit: { 2: { ox: 683, oy: 718, k: 300 / 593 }, 3: { ox: 661, oy: 695, k: 300 / 553 }, 4: { ox: 535, oy: 537, k: 300 / 477 }, 5: { ox: 709, oy: 673, k: 300 / 597 } } },
  yokoari: { key: 'yokoari', cx: 465, cy: 410, lat: 35.51227, lng: 139.62019, m: 0.194, up: 45, fit: { 1: { ox: 354, oy: 215, k: 0.95 }, 2: { ox: 1070, oy: 411, k: 0.95 }, 3: { ox: 353, oy: 1141, k: 0.95 } } },
  karena: { key: 'karena', cx: 465, cy: 330, lat: 35.46444, lng: 139.63056, m: 0.165, up: 60, fit: { 1: { ox: 345, oy: 285, k: 1.35 }, 3: { ox: 1045, oy: 285, k: 1.35 }, 4: { ox: 345, oy: 855, k: 1.35 }, 5: { ox: 1045, oy: 855, k: 1.35 }, 7: { ox: 345, oy: 1435, k: 1.35 } } },
  osakajo: { key: 'osakajo', cx: 465, cy: 345, lat: 34.68944, lng: 135.52972, m: 0.25, up: -50, fit: { 1: { ox: 952, oy: 750, k: 0.47 }, 2: { ox: 1025, oy: 712, k: 0.47 } } },
  escon: { key: 'escon', cx: 465, cy: 530, lat: 42.990155, lng: 141.54955, m: 0.356, up: 135, fit: { 1: { ox: 1497, oy: 870, k: 0.8 }, 2: { ox: 453, oy: 697, k: 0.755 }, 3: { ox: 1477, oy: 742, k: 0.755 } } },
  ajinomoto: { key: 'ajinomoto', cx: 465, cy: 400, lat: 35.664185, lng: 139.52708, m: 0.41, up: 64, fit: { 99: { ox: 427, oy: 402, k: 1.12 } } },
  // 1〜4階は全部の棟（右が会議棟・西・南）、6〜8階は会議棟だけを大きく
  bigsight: { key: 'bigsight', cx: 480, cy: 375, lat: 35.6309, lng: 139.79765, m: 0.98, up: 160, fit: { ...Object.fromEntries([1, 2, 3, 4].map((n) => [n, { ox: 1520, oy: 330, k: 0.7 }])), ...Object.fromEntries([6, 7, 8].map((n) => [n, { ox: 1960, oy: 540, k: 2.5, m: 0.275 }])) } },
};

const maker = (v: Venue) => (id: string, floor: number, px: number, py: number, place: string, placeEn: string, short: string, shortEn: string, o: Opt = {}): FloorToilet => {
  const { only, multi, side, ...rest } = o, f = v.fit[floor], dx = (px - f.ox) * f.k, dy = (py - f.oy) * f.k, a = (v.up * Math.PI) / 180;
  const m = f.m ?? v.m, e = (dx * Math.cos(a) - dy * Math.sin(a)) * m, n = (-dx * Math.sin(a) - dy * Math.cos(a)) * m;
  const kind = multi ? '多目的' : only === 'f' ? '女子' : only === 'm' ? '男子' : '', kindEn = multi ? ' (accessible)' : only === 'f' ? " (women's)" : only === 'm' ? " (men's)" : '';
  return { ext: `floor:${v.key}:${floor}-${id}`, floor, name: `${floor === 99 ? '' : `${floor}階 `}${place}の${kind}トイレ`, en: floor === 99 ? `${placeEn[0].toUpperCase()}${placeEn.slice(1)}${kindEn}` : `${floor}F, ${placeEn}${kindEn}`,
    short: only ? `${short}（${kind}）` : short, shortEn: only ? `${shortEn} (${only === 'f' ? 'W' : 'M'})` : shortEn,
    lat: Number((v.lat + n / 111000).toFixed(6)), lng: Number((v.lng + e / (111320 * Math.cos((v.lat * Math.PI) / 180))).toFixed(6)),
    approx: true, inside: true, x: Math.round(v.cx + dx), y: Math.round(v.cy + dy), side, ...rest, ...(multi ? { wc: true } : {}) };
};
const W = { wc: true } as const, WO = { wc: true, os: true } as const, B = { baby: true } as const;
const L = { side: 'left' } as const, R = { side: 'right' } as const, U = { side: 'up' } as const;

/* ───── バンテリンドーム ナゴヤ（2階のゲートの外＝開場前から使える所も2階の図に入れる） ───── */
const va = maker(ARENA.vantelin);
const isle = (id: string, x: number, y: number, n: string, o: Opt = {}) => va(id, 2, x, y, `${n}通路の近く`, `near aisle ${n}`, `${n}通路`, `Aisle ${n}`, o);
const vantelin: FloorToilet[] = [
  va('east', 2, 236, 133, 'ゲートの外・東チケット売場の横', 'outside the gates, by the East ticket office', '東チケット売場横', 'East tickets'),
  va('g2', 2, -17, 1104, 'ゲートの外・2ゲートの前', 'outside the gates, in front of Gate 2', '2ゲート前（外）', 'Gate 2 (outside)', W),
  va('g8', 2, 1312, 1168, 'ゲートの外・8ゲートの前', 'outside the gates, in front of Gate 8', '8ゲート前（外）', 'Gate 8 (outside)'),
  isle('45', 452, 385, '45'), isle('25', 915, 385, '25'), isle('39', 283, 750, '39', R), isle('19', 1083, 750, '19', L), isle('33', 515, 1078, '33', U), isle('13', 853, 1078, '13', U),
  va('w34', 2, 388, 232, '3ゲートと4ゲートの間', 'between Gates 3 and 4', '多目的', 'Accessible', { multi: true, baby: true }), va('w67', 2, 967, 232, '6ゲートと7ゲートの間', 'between Gates 6 and 7', '多目的', 'Accessible', { multi: true, baby: true }),
  va('w12', 2, 420, 1200, '1ゲートと2ゲートの間', 'between Gates 1 and 2', '多目的', 'Accessible', { multi: true, os: true, baby: true }),
  va('lf', 3, 243, 520, '3塁側・外野寄り', '3rd-base side, toward the outfield', '3塁側・外野寄り', '3B outfield', R), va('rf', 3, 1080, 545, '1塁側・外野寄り', '1st-base side, toward the outfield', '1塁側・外野寄り', '1B outfield', { ...WO, ...B, ...L }),
  va('3b', 3, 240, 903, '3塁側・託児室のとなり', '3rd-base side, next to the nursery', '3塁側・託児室横', '3B nursery', R), va('1b', 3, 1070, 965, '1塁側・大幸横丁の入口の近く', '1st-base side, near Daiko Yokocho', '1塁側・大幸横丁', '1B Daiko', L),
  va('wl', 3, 422, 306, 'レフト側', 'left field', '多目的', 'Accessible', { multi: true, baby: true }), va('wr', 3, 898, 312, 'ライト側', 'right field', '多目的', 'Accessible', { multi: true, baby: true }),
  va('w3', 3, 427, 1087, '3塁側・フレックスルームのとなり', '3rd-base side, next to the Flex Room', '多目的', 'Accessible', { multi: true, baby: true }),
  va('bl', 4, 388, 160, 'プライム・ボックスのレフト側', 'Prime Box, left field', 'レフト側', 'Left'), va('br', 4, 710, 172, 'プライム・ボックスのライト側', 'Prime Box, right field', 'ライト側', 'Right'),
  va('wbl', 4, 318, 160, 'レフト側', 'left field', '多目的', 'Accessible', { multi: true, os: true, baby: true, ...L }), va('wbr', 4, 775, 157, 'ライト側', 'right field', '多目的', 'Accessible', { multi: true, os: true, baby: true, ...R }),
  va('tl', 4, 137, 368, 'プライム・ツインの3塁側', 'Prime Twin, 3rd-base side', '3塁側', '3B side', R), va('tr', 4, 933, 370, 'プライム・ツインの1塁側', 'Prime Twin, 1st-base side', '1塁側', '1B side', L),
  va('pl', 4, 162, 750, 'プライム1の3塁側', 'Prime 1, 3rd-base side', 'プライム1・3塁側', 'Prime 1 3B', R), va('pr', 4, 908, 750, 'プライム1の1塁側', 'Prime 1, 1st-base side', 'プライム1・1塁側', 'Prime 1 1B', L),
  va('hl', 4, 428, 953, 'バックネット裏の3塁寄り', 'behind home plate, 3rd-base end', 'ネット裏・3塁寄り', 'Home 3B', U), va('hr', 4, 642, 952, 'バックネット裏の1塁寄り', 'behind home plate, 1st-base end', 'ネット裏・1塁寄り', 'Home 1B', U),
  va('wpl', 4, 320, 890, 'プライム1の3塁側', 'Prime 1, 3rd-base side', '多目的', 'Accessible', { multi: true, os: true, baby: true, ...U }),
  va('lf', 5, 188, 428, 'レフト側', 'left field', 'レフト側', 'Left', R), va('rf', 5, 1233, 428, 'ライト側', 'right field', 'ライト側', 'Right', L),
  va('3b', 5, 187, 915, '3塁側', '3rd-base side', '3塁側', '3B side', { ...B, ...R }), va('1b', 5, 1233, 915, '1塁側', '1st-base side', '1塁側', '1B side', { ...B, ...L }), va('home', 5, 712, 1248, 'バックネット裏', 'behind home plate', 'ネット裏', 'Home', U),
  va('wl', 5, 408, 192, 'レフト側', 'left field', '多目的', 'Accessible', { multi: true, baby: true }), va('wr', 5, 1008, 187, 'ライト側', 'right field', '多目的', 'Accessible', { multi: true, baby: true }),
  va('w3', 5, 419, 1170, '3塁側・エレベーターの近く', '3rd-base side, near the elevator', '多目的', 'Accessible', { multi: true, baby: true, ...U }),
];

/* ───── 横浜アリーナ ───── */
const ya = maker(ARENA.yokoari);
const yokoari: FloorToilet[] = [
  ya('w', 1, 65, 420, '西側', 'west side', '西側', 'West', { ...W, ...B }), ya('s', 1, 643, 420, '南側', 'south side', '南側', 'South', { ...WO, ...B }),
  ya('n', 2, 795, 90, '北側の角', 'north corner', '北', 'North', { ...W, ...B, ...R }), ya('e', 2, 1345, 90, '東側の角', 'east corner', '東', 'East', { ...B, ...L }), ya('w', 2, 795, 732, '西側の角', 'west corner', '西', 'West', { ...B, ...R }), ya('s', 2, 1345, 732, '南側の角', 'south corner', '南', 'South', { ...WO, ...B, ...L }),
  ya('n', 3, 109, 841, '北スタンドの角', 'North Stand corner', '北', 'North', R), ya('e', 3, 596, 841, '東スタンドの角', 'East Stand corner', '東', 'East', L), ya('w', 3, 109, 1441, '西スタンドの角', 'West Stand corner', '西', 'West', R), ya('s', 3, 596, 1441, '南スタンドの角', 'South Stand corner', '南', 'South', L),
];

/* ───── Kアリーナ横浜（男女の分け方は公演ごとに変わる＝公式。男女は書かない） ───── */
const ka = maker(ARENA.karena);
const ks = (id: string, f: number, x: number, y: number, n: string, o: Opt = {}) => ka(id, f, x, y, `${n}の近く`, `near ${n}`, `${n}`, `${n}`, o);
const karena: FloorToilet[] = [
  ks('l', 1, 232, 232, '101・102', W), ks('r', 1, 450, 235, '103・104', W), ks('l', 3, 860, 275, '301', WO), ks('r', 3, 1235, 275, '304', WO),
  ka('l', 4, 153, 910, '左側（301の上の階）', 'left side (above 301)', '左側', 'Left', U), ka('r', 4, 537, 910, '右側（304の上の階）', 'right side (above 304)', '右側', 'Right', U),
  ka('l', 5, 910, 990, '504の近く', 'near 504', '504 多目的', '504 accessible', { multi: true }), ka('r', 5, 1177, 987, '509の近く', 'near 509', '509 多目的', '509 accessible', { multi: true }),
  ka('ul', 7, 183, 1320, '左側・701の奥', 'left side, beyond 701', '701の奥', 'Beyond 701'), ka('ur', 7, 506, 1320, '右側・712の奥', 'right side, beyond 712', '712の奥', 'Beyond 712'),
  ks('703', 7, 183, 1508, '703'), ks('710', 7, 507, 1508, '710'), ks('705', 7, 303, 1548, '705'), ks('708', 7, 387, 1548, '708'),
];

/* ───── 大阪城ホール ───── */
const oj = maker(ARENA.osakajo);
const osakajo: FloorToilet[] = [
  oj('45', 1, 610, 328, 'アリーナ4と5の入口の間', 'between Arena entrances 4 and 5', '4と5の間', '4–5', { only: 'f', ...B, ...U }), oj('4', 1, 985, 325, 'アリーナ4の入口の近く', 'near Arena entrance 4', '4の近く', 'Near 4', { only: 'm', ...B, ...U }),
  oj('3n', 1, 1495, 617, 'アリーナ3の入口の近く（北寄り）', 'near Arena entrance 3 (north)', '3の北寄り', '3 north', { only: 'f', ...R }), oj('3s', 1, 1574, 850, 'アリーナ2と3の入口の間', 'between Arena entrances 2 and 3', '2と3の間', '2–3', { only: 'f', ...B, ...R }),
  oj('2', 1, 1540, 965, 'アリーナ2の入口の近く', 'near Arena entrance 2', '2の近く・臨時', 'Near 2, temporary', { only: 'm', ...R }),
  oj('12', 1, 1300, 1165, 'アリーナ1と2の入口の間', 'between Arena entrances 1 and 2', '1と2の間', '1–2', { only: 'f', ...B }), oj('1', 1, 920, 1180, 'アリーナ1の入口の近く', 'near Arena entrance 1', '1の近く', 'Near 1', { only: 'm', ...B }),
  oj('6', 1, 430, 895, 'アリーナ6の入口の近く', 'near Arena entrance 6', '6の近く', 'Near 6', { only: 'f', ...B, ...L }), oj('56', 1, 324, 610, 'アリーナ5と6の入口の間', 'between Arena entrances 5 and 6', '5と6の間', '5–6', { only: 'f', ...B, ...L }),
  oj('0708', 2, 1440, 1305, '07番・08番の扉の近く', 'near doors 07–08', '扉07・08', 'Doors 07–08', { only: 'f' }), oj('13', 2, 1890, 877, '13番の扉の近く', 'near door 13', '扉13 多目的', 'Door 13', { multi: true }),
];

/* ───── エスコンフィールド HOKKAIDO ───── */
const es = maker(ARENA.escon);
const escon: FloorToilet[] = [
  es('t11', 1, 1225, 447, 'TOWER 11 GATEの近く', 'near TOWER 11 GATE', 'TOWER 11 GATE', 'TOWER 11 GATE', U), es('lipo', 1, 1683, 375, 'リポビタンGATEの近く', 'near Lipovitan GATE', 'リポビタンGATE', 'Lipovitan GATE', { ...W, ...U }),
  es('113', 1, 1885, 820, '113〜115の裏', 'behind sections 113–115', '113〜115', '113–115', W), es('neo', 1, 1140, 955, 'F NEOBANK GATEの近く', 'near F NEOBANK GATE', 'F NEOBANK GATE', 'F NEOBANK', R),
  es('127', 1, 1316, 1016, '127の裏', 'behind section 127', '127', '127', { ...W, ...U }), es('122', 1, 1665, 1016, '122の裏', 'behind section 122', '122', '122', { ...W, ...U }),
  es('fl', 1, 1310, 1140, 'Fulltech GATEの左側', 'left of Fulltech GATE', 'Fulltech左', 'Fulltech L', W), es('fr', 1, 1712, 1078, 'Fulltech GATEの右側', 'right of Fulltech GATE', 'Fulltech右', 'Fulltech R', W),
  es('t11', 2, 185, 290, 'TOWER 11の近く', 'near TOWER 11', 'TOWER 11', 'TOWER 11', { ...W, ...L }), es('203', 2, 755, 205, '201〜205の裏', 'behind sections 201–205', '201〜205', '201–205', W),
  es('210', 2, 865, 424, '210の裏', 'behind section 210', '210', '210', L), es('coke', 2, 855, 838, 'Coca-Cola GATEの近く', 'near Coca-Cola GATE', 'Coca-Cola GATE', 'Coca-Cola GATE'),
  es('nana', 2, 260, 1020, '七つ星横丁の近く', 'near Nanatsuboshi Yokocho', '七つ星横丁', 'Nanatsuboshi', { ...W, ...U }), es('222', 2, 755, 995, '222の裏', 'behind section 222', '222', '222', W),
  es('311', 3, 1883, 484, '311の裏', 'behind section 311', '311', '311'), es('333', 3, 1115, 780, '333の裏', 'behind section 333', '333', '333', W),
  es('427', 3, 1222, 1016, '427・428の裏', 'behind sections 427–428', '427・428', '427–428'), es('421', 3, 1755, 980, '421・422の裏', 'behind sections 421–422', '421・422', '421–422', W),
];

/* ───── 味の素スタジアム（トイレの案内図はコンコースの1つだけ。公式に何階かが書かれていないので「コンコース」とだけ書く＝floor 99） ───── */
const aj = maker(ARENA.ajinomoto);
const OB = { os: true, baby: true } as const;
const ab = (n: string, x: number, y: number, o: Opt = {}) => aj(n.toLowerCase(), 99, x, y, `${n}の近く`, `near ${n}`, n, n, { ...OB, ...o });
const ajinomoto: FloorToilet[] = [
  ab('B39', 302, 160, { only: 'f', ...U }), ab('B37', 388, 156, { only: 'm', ...U }), ab('B32', 503, 156, U), ab('B30', 592, 174, { ...W, ...U }),
  ab('B27', 706, 258, U), ab('S24', 752, 356, { ...W, ...R }), ab('S19', 749, 454, R), ab('S17', 707, 541, R), ab('M14', 588, 618), ab('M11', 505, 648), ab('M6', 350, 650), ab('M3', 272, 626),
  aj('m1', 99, 236, 668, 'メイン1ゲートの近く', 'near Main Gate 1', 'メイン1ゲート 多目的', 'Main Gate 1', { multi: true, baby: true }), aj('m5', 99, 640, 662, 'メイン5ゲートの近く', 'near Main Gate 5', 'メイン5ゲート 多目的', 'Main Gate 5', { multi: true }),
  ab('N52', 148, 541, L), ab('N50', 109, 457, L), ab('N45', 100, 350, { ...W, ...L }), ab('N42', 147, 258, U),
];

/* ───── 東京ビッグサイト（公式の図は斜めから見た絵なので、真上から見た図に直す） ───── */
/** 階ごとに、斜めの絵の中で1階の真上に重ねるためのずれ（絵の点） */
const SHIFT: Record<string, [number, number]> = { 1: [0, 0], e2: [-115, 307], c2: [0, 340], s2: [0, 325], s3: [0, 495], 4: [0, 588], 6: [0, 610], 7: [0, 865], 8: [0, 1060] };
/** 斜めの絵の点 → 真上から見た点 */
export const flat = (x: number, y: number, sh = '1'): [number, number] => { const X = (x + SHIFT[sh][0]) / 0.866, Y = (y + SHIFT[sh][1]) / 0.5; return [(X + Y) / 2, (Y - X) / 2]; };
const bm = maker(ARENA.bigsight);
const bg = (id: string, floor: number, sh: string, x: number, y: number, place: string, placeEn: string, short: string, shortEn: string, o: Opt = {}) => bm(id, floor, ...flat(x, y, sh), place, placeEn, short, shortEn, o);
const ALL = { wc: true, os: true, baby: true } as const;
const bigsight: FloorToilet[] = [
  bg('e7', 1, '1', 370, 760, '東7・8ホールの間（東7側）', 'between East 7 and 8 (East 7 side)', '東7', 'East 7', { ...ALL, only: 'f', ...U }), bg('e8', 1, '1', 428, 797, '東7・8ホールの間（東8側）', 'between East 7 and 8 (East 8 side)', '東8', 'East 8', { ...ALL, only: 'm' }),
  bg('e6', 1, '1', 432, 854, '東6ホールの奥の角', 'far corner of East 6', '東6 奥', 'East 6 far', ALL), bg('e56', 1, '1', 519, 915, '東5・6ホールの間', 'between East 5 and 6', '東5・6', 'East 5/6', ALL), bg('e3', 1, '1', 614, 900, '東2・3ホールの間', 'between East 2 and 3', '東2・3', 'East 2/3', { ...ALL, ...U }),
  bg('e12', 1, '1', 738, 960, '東1・2ホールの間', 'between East 1 and 2', '東1・2', 'East 1/2', { ...ALL, ...U }), bg('e45', 1, '1', 621, 991, '東4・5ホールの間', 'between East 4 and 5', '東4・5', 'East 4/5'), bg('e4', 1, '1', 788, 1072, '東4ホールの入口側の角', 'entrance-side corner of East 4', '東4 入口側', 'East 4 entrance', ALL),
  bg('rest', 1, '1', 1014, 1138, '会議棟・レストランの並び', 'Conference Tower, by the restaurants', 'レストラン横', 'Restaurants', { ...ALL, ...L }),
  bg('c101', 1, '1', 1083, 1167, '会議棟・101会議室の横', 'Conference Tower, by room 101', '101の横', 'By 101', { ...ALL, ...U }), bg('c104', 1, '1', 1182, 1228, '会議棟・104会議室の横', 'Conference Tower, by room 104', '104の横', 'By 104', { ...ALL, ...R }),
  bg('ce', 1, '1', 1011, 1300, '会議棟の端（バス・タクシー乗り場の奥）', 'far end of the Conference Tower, past the bus and taxi stops', '会議棟の端', 'Tower far end', ALL), bg('cb', 1, '1', 1174, 1336, '会議棟・バス・タクシー乗り場の近く', 'Conference Tower, near the bus and taxi stops', 'バス・タクシー近く', 'Bus/taxi', { os: true, baby: true }),
  bg('w1', 1, '1', 1410, 1045, '西1ホールの中央', 'middle of West 1', '西1', 'West 1', { ...ALL, ...U }), bg('we', 1, '1', 1326, 1132, '西1ホールの入口側', 'entrance side of West 1', '西1 入口側', 'West 1 entrance', { os: true, baby: true }), bg('w2', 1, '1', 1540, 1115, '西2ホールの中央', 'middle of West 2', '西2', 'West 2', { os: true, baby: true }),
  bg('s1', 1, '1', 1672, 1083, '南1ホールのとなり', 'next to South 1', '南1', 'South 1', { ...ALL, ...L }), bg('p3a', 1, '1', 1855, 972, '南の立体駐車場（P3）', 'South parking (P3)', 'P3', 'P3', { ...B, ...L }), bg('p3b', 1, '1', 1938, 967, '南の立体駐車場（P3）の角', 'corner of South parking (P3)', 'P3の角', 'P3 corner', { wc: true, os: true, ...U }),
  bg('ee', 2, 'e2', 556, 534, '東の通路・いちばん奥', 'East passage, far end', '東の奥', 'East far end', { ...ALL, ...L }), bg('e2a', 2, 'e2', 716, 566, '東の通路・奥（東1〜3側）', 'East passage, far part (East 1–3 side)', '奥・東3側', 'Far, 1–3 side', { ...B, ...U }), bg('e2b', 2, 'e2', 668, 617, '東の通路・奥（東4〜6側）', 'East passage, far part (East 4–6 side)', '奥・東6側', 'Far, 4–6 side', B),
  bg('e2c', 2, 'e2', 820, 632, '東の通路・手前（東1〜3側）', 'East passage, near part (East 1–3 side)', '手前・東1側', 'Near, 1–3 side', { ...B, ...U }), bg('e2d', 2, 'e2', 770, 682, '東の通路・手前（東4〜6側）', 'East passage, near part (East 4–6 side)', '手前・東4側', 'Near, 4–6 side', B), bg('e2e', 2, 'e2', 957, 702, '東の通路の入口', 'entrance of the East passage', '東の入口', 'East entrance', { ...ALL, ...U }),
  bg('cn', 2, 'c2', 1119, 786, '会議棟・東へ向かう側', 'Conference Tower, toward the East Halls', '会議棟・東側', 'Tower, east', { ...ALL, ...U }), bg('cw', 2, 'c2', 1318, 969, '会議棟・西へ向かう側', 'Conference Tower, toward the West Halls', '会議棟・西側', 'Tower, west', { ...ALL, ...L }),
  bg('sa', 2, 's2', 1662, 720, '南の入口', 'South Halls entrance', '南の入口', 'South entrance', { ...ALL, ...L }), bg('sb', 2, 's2', 1821, 714, '南の通路の中ほど', 'middle of the South passage', '南の通路', 'South passage', { ...ALL, ...L }), bg('p3', 2, 's2', 1938, 643, '南の立体駐車場（P3）の角', 'corner of South parking (P3)', 'P3の角', 'P3 corner', { wc: true, os: true, ...U }),
  bg('s', 3, 's3', 1716, 575, '南展示棟', 'South Halls', '南', 'South', ALL),
  bg('w', 4, '4', 1521, 589, '西4ホールの外（屋上展示場の側）', 'outside West 4 (rooftop side)', '西4の外', 'Outside West 4', B), bg('s3', 4, '4', 1688, 477, '南3ホールの入口側', 'entrance side of South 3', '南3', 'South 3', { wc: true, baby: true, ...L }), bg('s34', 4, '4', 1814, 463, '南3・4ホールの間', 'between South 3 and 4', '南3・4', 'South 3/4', { ...ALL, ...R }), bg('s4', 4, '4', 1890, 411, '南4ホールの奥', 'far side of South 4', '南4', 'South 4', { ...ALL, ...R }),
  bg('n', 6, '6', 1271, 580, '会議棟・609の近く', 'Conference Tower, near 609', '609の近く', 'Near 609', { os: true, ...U }), bg('f', 6, '6', 1332, 613, '会議棟・610の側', 'Conference Tower, 610 side', '610の側', '610 side', { ...ALL, only: 'f' }), bg('m', 6, '6', 1238, 690, '会議棟・604の側', 'Conference Tower, 604 side', '604の側', '604 side', { ...ALL, only: 'm' }), bg('w', 6, '6', 1151, 651, '会議棟・601の近く', 'Conference Tower, near 601', '601の近く', 'Near 601', { os: true }),
  bg('a', 7, '7', 1195, 321, '会議棟・703の手前', 'Conference Tower, before 703', '703の手前', 'Before 703', { os: true, ...L }), bg('b', 7, '7', 1270, 313, '会議棟・703の横', 'Conference Tower, by 703', '703の横', 'By 703', { ...ALL, ...U }), bg('c', 7, '7', 1158, 412, '会議棟・702の近く', 'Conference Tower, near 702', '702の近く', 'Near 702', ALL),
  bg('a', 8, '8', 1263, 143, '会議棟・801の近く', 'Conference Tower, near 801', '801の近く', 'Near 801', { os: true, baby: true, ...U }), bg('b', 8, '8', 1194, 180, '会議棟・レストランの近く', 'Conference Tower, near the restaurant', 'レストランの近く', 'Near restaurant', ALL),
];

const day = '2026-12-26';
export const ARENAS: Floor[] = [
  { key: 'vantelin', venue: 'バンテリンドーム', title: 'バンテリンドーム ナゴヤ', en: 'Vantelin Dome Nagoya', prefecture: '愛知県', src: 'https://www.nagoya-dome.co.jp/guidemap.php', guide: 'https://www.nagoya-dome.co.jp/guidemap.php', checked: day, w: 930, h: 800, levels: [2, 3, 4, 5], toilets: vantelin },
  { key: 'yokoari', venue: '横浜アリーナ', en: 'Yokohama Arena', prefecture: '神奈川県', src: 'https://www.yokohama-arena.co.jp/floormap/2f.html', guide: 'https://www.yokohama-arena.co.jp/floormap/2f.html', checked: day, w: 930, h: 800, levels: [1, 2, 3], toilets: yokoari },
  { key: 'karena', venue: 'Kアリーナ横浜', en: 'K-Arena Yokohama', prefecture: '神奈川県', src: 'https://k-arena.com/floor', guide: 'https://k-arena.com/floor', checked: day, w: 930, h: 660, levels: [1, 3, 4, 5, 7], toilets: karena },
  { key: 'osakajo', venue: '大阪城ホール', en: 'Osaka-jo Hall', prefecture: '大阪府', src: 'https://www.osaka-johall.com/floorguide/', guide: 'https://www.osaka-johall.com/floorguide/', checked: day, w: 930, h: 690, levels: [1, 2], toilets: osakajo },
  { key: 'escon', venue: 'エスコンフィールド', title: 'エスコンフィールド HOKKAIDO', en: 'ES CON FIELD HOKKAIDO', prefecture: '北海道', src: 'https://www.hkdballpark.com/pdf/floormap.pdf', guide: 'https://www.hkdballpark.com/pdf/floormap.pdf', checked: day, w: 930, h: 890, levels: [1, 2, 3], toilets: escon },
  { key: 'ajinomoto', venue: '味の素スタジアム', en: 'Ajinomoto Stadium', prefecture: '東京都', src: 'https://www.ajinomotostadium.com/seat/', guide: 'https://www.ajinomotostadium.com/seat/', checked: day, w: 930, h: 780, levels: [99], toilets: ajinomoto },
  { key: 'bigsight', venue: 'ビッグサイト', title: '東京ビッグサイト', en: 'Tokyo Big Sight', prefecture: '東京都', src: 'https://www.bigsight.jp/visitor/floormap/', guide: 'https://www.bigsight.jp/visitor/floormap/', checked: day, w: 960, h: 760, levels: [1, 2, 3, 4, 6, 7, 8], toilets: bigsight },
];
