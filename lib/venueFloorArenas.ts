import type { Floor, FloorToilet } from './venueFloor';

/**
 * 有名な会場の館内図をまとめて（運営者の依頼 2026-12-26「有名所をまずやれるやつ全部やる」）。
 * バンテリンドーム ナゴヤ・横浜アリーナ・Kアリーナ横浜・大阪城ホール・エスコンフィールド・味の素スタジアム。
 * - 会場の公式サイトのフロアマップ（2026-12-26 に確認）で、どの階のどこにあるかを1つずつ読んだ。位置と印の有無という事実だけを使い、図は簡単な線で描き直した
 * - 公式に名前が無いので、名前は作らず「45通路の近く」のように場所だけを書く（運営者の指示）
 * - 緯度経度は、会場の真ん中の位置と図の向きから計算した目安（館内図の外には出さない）
 */
type Side = FloorToilet['side'];
type Opt = Partial<Pick<FloorToilet, 'wc' | 'os' | 'baby' | 'babyW'>> & { only?: 'f' | 'm'; /** 多目的トイレだけの所 */ multi?: true; /** 男女共用・車いす対応の所 */ uni?: true; /** 公式の「ユニバーサルトイレ」（車いす対応の「バリアフリートイレ」とは別の印） */ share?: true; side?: Side; short?: string; shortEn?: string };
/** 階ごとの合わせ方：公式の図の (ox, oy) を、館内図の真ん中 (cx, cy) に置いて k 倍 */
export type Fit = { ox: number; oy: number; k: number; /** この階だけ、館内図の1が何mかがちがうとき */ m?: number };
type Venue = { key: string; cx: number; cy: number; lat: number; lng: number; /** 館内図の1が何mか */ m: number; /** 図の上の方角（北＝0・東＝90） */ up: number; fit: Record<number, Fit> };

export const ARENA: Record<'vantelin' | 'yokoari' | 'karena' | 'osakajo' | 'escon' | 'ajinomoto' | 'bigsight' | 'ariake' | 'portmesse' | 'marinemesse' | 'kitamesse' | 'koshien' | 'hamasta' | 'ssa' | 'budokan' | 'toyota' | 'paypay' | 'pia' | 'glion' | 'igarena' | 'kokugikan' | 'tdome' | 'skyexpo' | 'gardent' | 'hanazono', Venue> = {
  // 図の上が東（搬入口の側）・下がメインエントランス
  skyexpo: { key: 'skyexpo', cx: 465, cy: 380, lat: 34.852894, lng: 136.821213, m: 0.47, up: 90, fit: { 1: { ox: 626, oy: 625, k: 0.8 } } },
  // 図の上がステージ。方角は確かめられないので、緯度経度は会場の真ん中へ寄せる（m を小さく）
  gardent: { key: 'gardent', cx: 465, cy: 320, lat: 35.638543, lng: 139.792928, m: 0.06, up: 0, fit: { 2: { ox: 1055, oy: 570, k: 0.68 }, 3: { ox: 1040, oy: 560, k: 0.68 }, 4: { ox: 1055, oy: 555, k: 0.68 }, 5: { ox: 1050, oy: 560, k: 0.68 } } },
  // 公式の図は階ごとにスタンドを外へずらして描いてあるので、グラウンドのまわりの位置へもどした（hz）
  hanazono: { key: 'hanazono', cx: 465, cy: 385, lat: 34.669327, lng: 135.626569, m: 0.06, up: 0, fit: Object.fromEntries([1, 2, 3].map((n) => [n, { ox: 528, oy: 1008, k: 1.6 }])) },
  vantelin: { key: 'vantelin', cx: 465, cy: 420, lat: 35.185955, lng: 136.947395, m: 0.377, up: 105, fit: { 2: { ox: 683, oy: 718, k: 300 / 593 }, 3: { ox: 661, oy: 695, k: 300 / 553 }, 4: { ox: 535, oy: 537, k: 300 / 477 }, 5: { ox: 709, oy: 673, k: 300 / 597 } } },
  yokoari: { key: 'yokoari', cx: 465, cy: 410, lat: 35.51227, lng: 139.62019, m: 0.194, up: 45, fit: { 1: { ox: 354, oy: 215, k: 0.95 }, 2: { ox: 1070, oy: 411, k: 0.95 }, 3: { ox: 353, oy: 1141, k: 0.95 } } },
  karena: { key: 'karena', cx: 465, cy: 330, lat: 35.46444, lng: 139.63056, m: 0.165, up: 60, fit: { 1: { ox: 345, oy: 285, k: 1.35 }, 3: { ox: 1045, oy: 285, k: 1.35 }, 4: { ox: 345, oy: 855, k: 1.35 }, 5: { ox: 1045, oy: 855, k: 1.35 }, 7: { ox: 345, oy: 1435, k: 1.35 } } },
  osakajo: { key: 'osakajo', cx: 465, cy: 345, lat: 34.68944, lng: 135.52972, m: 0.25, up: -50, fit: { 1: { ox: 952, oy: 750, k: 0.47 }, 2: { ox: 1025, oy: 712, k: 0.47 } } },
  escon: { key: 'escon', cx: 465, cy: 530, lat: 42.990155, lng: 141.54955, m: 0.356, up: 135, fit: { 1: { ox: 1497, oy: 870, k: 0.8 }, 2: { ox: 453, oy: 697, k: 0.755 }, 3: { ox: 1477, oy: 742, k: 0.755 } } },
  ajinomoto: { key: 'ajinomoto', cx: 465, cy: 400, lat: 35.664185, lng: 139.52708, m: 0.41, up: 64, fit: { 99: { ox: 427, oy: 402, k: 1.12 } } },
  // 1〜4階は全部の棟（右が会議棟・西・南）、6〜8階は会議棟だけを大きく
  bigsight: { key: 'bigsight', cx: 480, cy: 375, lat: 35.6309, lng: 139.79765, m: 0.98, up: 160, fit: { ...Object.fromEntries([1, 2, 3, 4].map((n) => [n, { ox: 1520, oy: 330, k: 0.7 }])), ...Object.fromEntries([6, 7, 8].map((n) => [n, { ox: 1960, oy: 540, k: 2.5, m: 0.275 }])) } },
  ariake: { key: 'ariake', cx: 465, cy: 420, lat: 35.64327, lng: 139.79453, m: 0.158, up: 237, fit: { 1: { ox: 403, oy: 453, k: 1.25 }, 2: { ox: 434, oy: 393, k: 1.5 }, 3: { ox: 425, oy: 390, k: 1.333 }, 4: { ox: 481, oy: 397, k: 1.646 } } },
  // 点は公式の図から直した「第3展示館の真ん中からの距離（m）」（右が北・下が東）。第1展示館だけは向きと位置を見やすく変えてある＝pmAt
  portmesse: { key: 'portmesse', cx: 465, cy: 500, lat: 35.048133, lng: 136.845806, m: 1 / 2.2, up: 270, fit: { 1: { ox: 120, oy: 133, k: 2.2 }, 2: { ox: 120, oy: 133, k: 2.2 } } },
  kitamesse: { key: 'kitamesse', cx: 465, cy: 450, lat: 33.889648, lng: 130.885406, m: 0.163, up: 15, fit: { 1: { ox: 640, oy: 737, k: 0.72 } } },
  // 点は koAt で1つの図にそろえてある（公式は内野・アルプスと外野が別の図）
  koshien: { key: 'koshien', cx: 465, cy: 415, lat: 34.72125, lng: 135.36158, m: 0.28, up: 180, fit: { 1: { ox: 585, oy: 105, k: 1 }, 2: { ox: 585, oy: 105, k: 1 }, 3: { ox: 585, oy: 105, k: 1 } } },
  hamasta: { key: 'hamasta', cx: 460, cy: 400, lat: 35.44339, lng: 139.64006, m: 0.36, up: 325, fit: Object.fromEntries([1, 2, 3, 4].map((n) => [n, { ox: 750, oy: n < 3 ? 830 : 750, k: n < 3 ? 0.71 : 0.86 }])) },
  ssa: { key: 'ssa', cx: 465, cy: 370, lat: 35.895, lng: 139.6308, m: 0.3, up: 20, fit: { 1: { ox: 310, oy: 235, k: 1.4 }, 2: { ox: 310, oy: 249, k: 1.4 }, 3: { ox: 322, oy: 226, k: 1.4 }, 4: { ox: 324, oy: 215, k: 1.4 }, 5: { ox: 300, oy: 204, k: 1.4 } } },
  // 1階は客席の外の壁まで、2階は外の通路まで。建物は北から東へ約13度まわっている（地図データの外形）
  budokan: { key: 'budokan', cx: 465, cy: 365, lat: 35.693358, lng: 139.749872, m: 0.146, up: 13, fit: { 1: { ox: 556, oy: 1352, k: 0.528 }, 2: { ox: 553, oy: 1289, k: 0.652 } } },
  // 点はデジタルマップの画面の点。右がホームベース側（3ゲート）・上が海側。正確な方角は確かめられないので、緯度経度は会場の真ん中へ寄せる（m を小さく）＝外の地図でちがう方角に出さない
  paypay: { key: 'paypay', cx: 465, cy: 440, lat: 33.59528, lng: 130.36222, m: 0.06, up: 0, fit: { 1: { ox: 470, oy: 1017, k: 0.9 }, 2: { ox: 452, oy: 1050, k: 0.88 }, 3: { ox: 450, oy: 991, k: 0.95 }, 4: { ox: 460, oy: 1027, k: 1 }, 5: { ox: 470, oy: 1022, k: 1 }, 6: { ox: 470, oy: 1022, k: 1 } } },
  // 図の下がメインゲート。向きは、まわりの街区の向き（地図データ）に合わせた目安
  toyota: { key: 'toyota', cx: 465, cy: 365, lat: 35.626398, lng: 139.780572, m: 0.17, up: 326, fit: { 3: { ox: 900, oy: 604, k: 0.6 }, 4: { ox: 900, oy: 631, k: 0.6 }, 5: { ox: 900, oy: 645, k: 0.56 } } },
  marinemesse: { key: 'marinemesse', cx: 465, cy: 450, lat: 33.607263, lng: 130.402104, m: 0.186, up: 310, fit: { 1: { ox: 570, oy: 500, k: 0.85 }, 2: { ox: 575, oy: 527, k: 0.85 } } },
  // 図の下が「みなとみらい大通り」側（ペデストリアンデッキ）。舞台の裏は公式の図に無い
  pia: { key: 'pia', cx: 465, cy: 420, lat: 35.455664, lng: 139.628552, m: 0.102, up: 236, fit: { 1: { ox: 513, oy: 390, k: 0.93 }, 2: { ox: 513, oy: 390, k: 0.93 }, 3: { ox: 513, oy: 390, k: 0.93 }, 4: { ox: 513, oy: 390, k: 0.93 } } },
  // 図の左が山側（北）
  glion: { key: 'glion', cx: 465, cy: 330, lat: 34.681815, lng: 135.196072, m: 0.196, up: 82, fit: { 1: { ox: 450, oy: 245, k: 1.15 }, 2: { ox: 448, oy: 245, k: 1.15 }, 5: { ox: 447, oy: 265, k: 1.12 } } },
  igarena: { key: 'igarena', cx: 465, cy: 440, lat: 35.190096, lng: 136.902466, m: 0.19, up: 35, fit: { 1: { ox: 465, oy: 425, k: 0.95 }, 2: { ox: 447, oy: 393, k: 0.95 }, 4: { ox: 465, oy: 425, k: 0.95 } } },
  // 点は図の真ん中からの距離（tdA が角度から出す）。方角は確かめられないので、緯度経度は会場の真ん中へ寄せる（m を小さく）
  tdome: { key: 'tdome', cx: 465, cy: 400, lat: 35.70564, lng: 139.75189, m: 0.06, up: 0, fit: Object.fromEntries([1, 2, 98, 3, 4].map((n) => [n, { ox: 0, oy: 0, k: 1 }])) },
  // 図の下が正面入口（国技館通りの側）
  kokugikan: { key: 'kokugikan', cx: 465, cy: 480, lat: 35.696921, lng: 139.793479, m: 0.142, up: 103, fit: { 1: { ox: 458, oy: 570, k: 0.9 }, 2: { ox: 1364, oy: 613, k: 0.9 } } },
};

const maker = (v: Venue) => (id: string, floor: number, px: number, py: number, place: string, placeEn: string, short: string, shortEn: string, o: Opt = {}): FloorToilet => {
  const { only, multi, uni, share, side, ...rest } = o, f = v.fit[floor], dx = (px - f.ox) * f.k, dy = (py - f.oy) * f.k, a = (v.up * Math.PI) / 180;
  const m = f.m ?? v.m, e = (dx * Math.cos(a) - dy * Math.sin(a)) * m, n = (-dx * Math.sin(a) - dy * Math.cos(a)) * m;
  const kind = share ? 'ユニバーサル' : uni ? '男女共用・車いす対応' : multi ? '多目的' : only === 'f' ? '女子' : only === 'm' ? '男子' : '', kindEn = share ? ' (universal)' : uni ? ' (all-gender / accessible)' : multi ? ' (accessible)' : only === 'f' ? " (women's)" : only === 'm' ? " (men's)" : '';
  return { ext: `floor:${v.key}:${floor}-${id}`, floor, name: `${floor === 99 ? '' : floor === 98 ? '外野 ' : `${floor}階 `}${place}の${kind}トイレ`, en: floor > 90 ? `${floor === 98 ? 'Outfield, ' : ''}${floor === 98 ? placeEn : placeEn[0].toUpperCase() + placeEn.slice(1)}${kindEn}` : `${floor}F, ${placeEn}${kindEn}`,
    short: only ? `${short}（${kind}）` : short, shortEn: only ? `${shortEn} (${only === 'f' ? 'W' : 'M'})` : shortEn,
    lat: Number((v.lat + n / 111000).toFixed(6)), lng: Number((v.lng + e / (111320 * Math.cos((v.lat * Math.PI) / 180))).toFixed(6)),
    approx: true, inside: true, x: Math.round(v.cx + dx), y: Math.round(v.cy + dy), side, ...rest, ...(multi || uni ? { wc: true } : {}) };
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

/* ───── 有明アリーナ（公式のフロアマップ。メインアリーナの側だけ＝サブアリーナ・レストランの側は入れない） ───── */
const ak = maker(ARENA.ariake);
const gate = (id: string, floor: number, x: number, y: number, n: string, o: Opt = {}) => ak(id, floor, x, y, `${n.replace('-', '・')}番ゲートの近く`, `near Gate ${n}`, `${n.replace('-', '・')}番`, `Gate ${n}`, o);
const ariake: FloorToilet[] = [
  gate('6u', 1, 631, 338, '6', { uni: true, baby: true, short: '6番 共用', shortEn: 'Gate 6 all', ...R }), gate('6f', 1, 618, 403, '6', { only: 'f', ...L }), gate('5m', 1, 624, 552, '5', { only: 'm', ...WO, ...R }),
  gate('9u', 2, 285, 188, '9-10', { uni: true, os: true, short: '9・10番 共用', shortEn: 'Gate 9-10 all', ...U }), gate('89', 2, 419, 190, '8-9', U), gate('7u', 2, 565, 188, '7-8', { uni: true, os: true, baby: true, short: '7・8番 共用', shortEn: 'Gate 7-8 all', ...U }),
  ak('ent', 2, 228, 331, '入口（10番ゲートの側）', 'by the entrance (Gate 10 side)', '入口', 'Entrance', { ...W, ...L }), gate('7f', 2, 619, 306, '7', { only: 'f', ...R }), gate('4m', 2, 618, 473, '4', { only: 'm', ...W, ...R }),
  gate('2u', 2, 282, 597, '1-2', { uni: true, os: true, baby: true, short: '1・2番 共用', shortEn: 'Gate 1-2 all' }), gate('23', 2, 419, 597, '2-3'), gate('3u', 2, 562, 597, '3-4', { uni: true, os: true, short: '3・4番 共用', shortEn: 'Gate 3-4 all' }),
  gate('21u', 3, 205, 202, '21', { uni: true, os: true, short: '21番 共用', shortEn: 'Gate 21 all', ...L }), gate('21m', 3, 280, 187, '21', { only: 'm', ...U }), gate('20f', 3, 382, 181, '19-20', { only: 'f' }), gate('18m', 3, 462, 183, '18-19', { only: 'm', ...W, ...U }), gate('17m', 3, 568, 187, '17', { only: 'm' }),
  gate('16u', 3, 640, 202, '16-17', { uni: true, os: true, baby: true, short: '16・17番 共用', shortEn: 'Gate 16-17 all', ...R }), gate('15m', 3, 667, 274, '15-16', { only: 'm', ...R }), gate('14f', 3, 667, 352, '14-15', { only: 'f', ...R }), gate('13f', 3, 667, 428, '13-14', { only: 'f', ...R }), gate('12f', 3, 667, 507, '12-13', { only: 'f', ...R }),
  gate('12u', 3, 640, 578, '12', { uni: true, os: true, short: '12番 共用', shortEn: 'Gate 12 all', ...R }), gate('11m', 3, 568, 594, '11-12', { only: 'm' }), gate('26m', 3, 280, 594, '26-27', { only: 'm' }), gate('25u', 3, 205, 578, '25-26', { uni: true, os: true, baby: true, short: '25・26番 共用', shortEn: 'Gate 25-26 all', ...L }),
  gate('24f', 3, 185, 507, '24-25', { only: 'f', ...L }), gate('22m', 3, 185, 274, '22', { only: 'm', ...L }),
  gate('33', 4, 328, 243, '33', { multi: true, ...L }), gate('30', 4, 635, 551, '30', { multi: true, ...R }),
];

/* ───── ポートメッセなごや（第1〜第3展示館。イベント館・コンベンションセンター・交流センターは入れない） ───── */
/** 公式の図の点 → 第3展示館の真ん中からの距離（m）。第1展示館は入口の側を上にして、近くに大きめに置く */
export const pmAt = (hall: 1 | 2 | 3, x: number, y: number, level = 1): [number, number] => hall === 3 ? [(x - 163) * 0.3315, (y - 351) * 0.3315] : hall === 2 ? [223 - (y - 297) * 0.22, 89 + (x - 240) * 0.22] : [120 - (x - 525) * 0.51, 245 - (y - (level === 2 ? 864 : 231)) * 0.51];
const pt = maker(ARENA.portmesse);
const pm = (hall: 1 | 2 | 3, id: string, floor: number, x: number, y: number, place: string, placeEn: string, short: string, shortEn: string, o: Opt = {}): FloorToilet => {
  const f = pt(`${hall}${id}`, floor, ...pmAt(hall, x, y, floor), `第${hall}展示館 ${place}`, `Exhibition Hall ${hall}, ${placeEn}`, hall === 1 ? short : `第${hall} ${short}`, hall === 1 ? shortEn : `Hall ${hall} ${shortEn}`, o);
  if (hall !== 1) return f;
  const u = (x - 525) * 0.33, v = (y - (floor === 2 ? 864 : 231)) * 0.33; // 第1展示館の本当の位置（地図データの建物の向き）
  return { ...f, lat: Number((35.047177 + (-0.71 * u - 0.71 * v) / 111000).toFixed(6)), lng: Number((136.848962 + (0.71 * u - 0.71 * v) / 91000).toFixed(6)) };
};
const portmesse: FloorToilet[] = [
  pm(1, 'fa', 1, 353, 392, '入口側・ホールAの前', 'entrance side, Hall A', 'A 入口側', 'A front', { only: 'm', ...W, ...U }), pm(1, 'fb', 1, 457, 392, '入口側・ホールBの前', 'entrance side, Hall B', 'B 入口側', 'B front', { only: 'f', ...U }), pm(1, 'fc', 1, 565, 392, '入口側・ホールCの前', 'entrance side, Hall C', 'C 入口側', 'C front', { only: 'm', ...U }), pm(1, 'fd', 1, 682, 392, '入口側・ホールDの前', 'entrance side, Hall D', 'D 入口側', 'D front', { ...W, ...U }),
  pm(1, 'ba', 1, 375, 62, '奥・ホールAの側', 'far side, Hall A', 'A 奥', 'A far', { only: 'f' }), pm(1, 'bb', 1, 481, 62, '奥・ホールBの側', 'far side, Hall B', 'B 奥', 'B far', { only: 'm' }), pm(1, 'bc', 1, 587, 62, '奥・ホールCの側', 'far side, Hall C', 'C 奥', 'C far', { only: 'f' }),
  pm(1, 'bd', 1, 697, 62, '奥・ホールDの側（D1搬入口の左）', 'far side, Hall D', 'D 奥', 'D far'), pm(1, 'be', 1, 755, 62, '奥・ホールDの角の側', 'far side, Hall D corner', 'D 奥の角', 'D far corner', { only: 'm', ...L }),
  pm(1, 'ga', 2, 353, 1020, 'ホールAの前', 'Hall A', 'A', 'A', { only: 'f', ...W, ...U }), pm(1, 'gb', 2, 457, 1020, 'ホールBの前', 'Hall B', 'B', 'B', { only: 'm', ...U }), pm(1, 'gc', 2, 564, 1020, 'ホールCの前', 'Hall C', 'C', 'C', { only: 'f', ...U }), pm(1, 'gd', 2, 669, 1020, 'ホールDの前', 'Hall D', 'D', 'D', { only: 'm', ...W, ...U }), pm(1, 'ge', 2, 718, 1026, '206号室の横', 'by room 206', '206の横', 'by 206', L),
  pm(2, 'nw', 1, 88, 33, '北西の角', 'north-west corner', '北西', 'NW', { ...W, ...U }), pm(2, 'ne', 1, 390, 33, '北東の角', 'north-east corner', '北東', 'NE'), pm(2, 'sw', 1, 88, 560, '南西の角', 'south-west corner', '南西', 'SW', U), pm(2, 'se', 1, 390, 563, '南東の角', 'south-east corner', '南東', 'SE', W),
  pm(3, 'a', 1, 286, 111, '北側・西の端', 'north side, west end', '北側 1', 'north 1', { ...W, ...R }), pm(3, 'b', 1, 286, 267, '北側・真ん中より西', 'north side, west of the middle', '北側 2', 'north 2', R), pm(3, 'c', 1, 286, 432, '北側・真ん中より東', 'north side, east of the middle', '北側 3', 'north 3', R), pm(3, 'd', 1, 286, 591, '北側・東の端', 'north side, east end', '北側 4', 'north 4', { ...W, ...R }),
];

/* ───── マリンメッセ福岡A館 ───── */
const mm = maker(ARENA.marinemesse);
const marinemesse: FloorToilet[] = [
  mm('l', 1, 278, 574, '展示室の左（入口から見て）', 'left of the hall (from the entrance)', '左', 'Left', { ...W, ...L }), mm('r', 1, 898, 574, '展示室の右（入口から見て）', 'right of the hall (from the entrance)', '右', 'Right', { ...W, ...R }), mm('out', 1, 985, 926, '屋外（建物の外・右の角）', 'outdoors, right corner of the building', '屋外', 'Outdoor'),
  mm('conf', 2, 803, 85, '大会議室の横（奥）', 'by the Large Conference Room (far side)', '大会議室の横', 'By conf. room', W),
  mm('sea2', 2, 290, 325, '海のモールの奥', 'Oceans Mall, far part', '海のモール 奥', 'Oceans Mall far', { ...W, ...L }), mm('sea1', 2, 285, 735, '海のモールの手前（入口側）', 'Oceans Mall, entrance side', '海のモール 手前', 'Oceans Mall near', { ...W, ...L }),
  mm('mt2', 2, 896, 325, '山のモールの奥', 'Mountain Mall, far part', '山のモール 奥', 'Mountain Mall far', R), mm('mt1', 2, 895, 735, '山のモールの手前（入口側）', 'Mountain Mall, entrance side', '山のモール 手前', 'Mountain Mall near', { ...W, ...R }),
];

/* ───── 北九州メッセ（公式の1階の図面。男女の別は書かれていない。業務員室の通路の1か所と3階の会議室は入れない） ───── */
const km = maker(ARENA.kitamesse);
const kitamesse: FloorToilet[] = [
  km('ent', 1, 366, 258, 'エントランスホール（コインロッカーの奥）', 'Entrance hall, behind the coin lockers', '入口ホール', 'Entrance hall', R),
  km('a1', 1, 1010, 512, 'A展示場の東側（AIMの側）', 'Hall A, east side (AIM side)', 'A 東側', 'A east', { ...W, ...R }), km('b1', 1, 1010, 820, 'B展示場の東側（AIMの側）', 'Hall B, east side (AIM side)', 'B 東側', 'B east', { ...W, ...R }), km('c1', 1, 1010, 1052, 'C展示場の東側（AIMの側）', 'Hall C, east side (AIM side)', 'C 東側', 'C east', { ...W, ...R }),
  km('a2', 1, 283, 375, 'A展示場の西側', 'Hall A, west side', 'A 西側', 'A west', L), km('b2', 1, 283, 683, 'B展示場の西側', 'Hall B, west side', 'B 西側', 'B west', L), km('c2', 1, 283, 990, 'C展示場の西側', 'Hall C, west side', 'C 西側', 'C west', L),
  km('u', 1, 492, 1264, 'C展示場の奥（ユーティリティースペースの横）', 'far end of Hall C, by the utility space', 'C 奥', 'C far', L),
];

/* ───── 阪神甲子園球場（公式の「球場内マップ」は、内野・アルプスの図と外野の図。1つの球場の形にそろえて置く） ───── */
/** 公式の図の点 → 1つの図の点。part：in＝内野・アルプス、out＝外野。1階のアルプス（1・2・13・14号門）は2階の真下へ寄せる */
export const koAt = (part: 'in' | 'out', floor: number, x: number, y: number): [number, number] =>
  part === 'out' ? [x - 7, y - (floor === 3 ? 270 : floor === 2 ? 495 : 725)] : [floor === 1 ? x + (x < 585 ? 88 : -88) : x, floor === 3 ? y : y - 395];
const kz = maker(ARENA.koshien);
const ko = (part: 'in' | 'out') => (id: string, floor: number, x: number, y: number, n: string, o: Opt = {}) => {
  const gateNo = /^\d+$/.test(n), en = gateNo ? `Gate ${n}` : `aisle ${n}`; // 公式：男女とも全トイレにベビーベッドあり
  return kz(id, floor, ...koAt(part, floor, x, y), gateNo ? `${n}号門の近く` : `${n}通路の近く`, `near ${en}`, gateNo ? `${n}号門` : n, en, { baby: true, ...o });
};
const ki = ko('in'), kx = ko('out');
const koshien: FloorToilet[] = [
  ki('g14', 1, 150, 440, '14', { only: 'f', ...R }), ki('g13', 1, 191, 550, '13', { only: 'm', ...R }), ki('g1', 1, 1017, 440, '1', { only: 'f', ...L }), ki('g2', 1, 976, 550, '2', { only: 'm', ...L }),
  kx('g15', 1, 232, 657, '15'), kx('g16', 1, 383, 540, '16'), kx('g22', 1, 804, 528, '22'), kx('g24', 1, 951, 658, '24'),
  ki('2l', 2, 212, 442, '2-L', { only: 'm', ...R }), ki('2k', 2, 249, 546, '2-K', { only: 'f', ...R }), ki('2a', 2, 956, 442, '2-A', { only: 'm', ...L }), ki('2b', 2, 918, 546, '2-B', { only: 'f', ...L }),
  ki('2jw', 2, 248, 642, '2-J', { multi: true, os: true, ...R }), ki('2cw', 2, 918, 643, '2-C', { multi: true, os: true, ...L }),
  ki('2i', 2, 366, 691, '2-I', R), ki('2d', 2, 803, 695, '2-D', L), ki('g10', 2, 388, 785, '10', { ...WO }), ki('g5', 2, 775, 791, '5'),
  kx('2c1', 2, 484, 277, '19', { only: 'f', ...U }), kx('2c2', 2, 457, 312, '19', { only: 'm', ...L }), kx('2c3', 2, 698, 277, '20', { only: 'f', ...U }), kx('2r', 2, 815, 335, '22', WO), kx('2le', 2, 215, 436, '15'), kx('2re', 2, 969, 435, '24'),
  ki('3mw', 3, 249, 254, '3-M', { multi: true, os: true, ...L }), ki('3l', 3, 321, 221, '3-L', { only: 'm', ...R }), ki('3k', 3, 343, 257, '3-K', { only: 'f', ...R }), ki('3j', 3, 400, 403, '3-J', { only: 'f', ...L }), ki('3i', 3, 443, 419, '3-I', { only: 'm' }),
  ki('3dw', 3, 918, 252, '3-D', { multi: true, os: true, ...R }), ki('3e', 3, 846, 221, '3-E', { only: 'm', ...L }), ki('3f', 3, 830, 257, '3-F', { only: 'f', ...L }), ki('3g', 3, 768, 403, '3-G', { only: 'f', ...R }), ki('3h', 3, 725, 419, '3-H', { only: 'm' }),
  kx('l45', 3, 287, 155, 'L-4・L-5', WO), kx('l67', 3, 408, 91, 'L-6・L-7'), kx('r45', 3, 776, 91, 'R-4・R-5'), kx('r67', 3, 893, 155, 'R-6・R-7', WO),
];

/* ───── 横浜スタジアム（公式の図を半分の大きさにした点。R階にはトイレの印が無い） ───── */
const hs = maker(ARENA.hamasta);
const hi = (id: string, f: number, x: number, y: number, n: string, o: Opt = {}) => hs(id, f, x, y, `${n}通路の近く`, `near aisle ${n}`, `${n}通路`, `Aisle ${n}`, o);
const hamasta: FloorToilet[] = [
  hs('g7', 1, 533, 515, '7ゲートの近く', 'near Gate 7', '7ゲート', 'Gate 7', { ...B, ...L }), hs('g8', 1, 966, 515, '8ゲートの近く', 'near Gate 8', '8ゲート', 'Gate 8', { ...B, ...R }),
  hs('ev', 1, 278, 592, 'レフトウィング席のエレベーターの近く', 'by the Wing Star Side elevator', 'レフト側', 'Left', { only: 'f', ...W, ...B, ...U }), hs('evm', 1, 266, 660, 'チケット売場の近く', 'near the ticket office', 'チケット売場', 'Tickets', { only: 'm' }),
  hi('21', 2, 444, 800, '21', R), hi('19', 2, 464, 857, '19', { only: 'f', ...L }), hi('17', 2, 522, 926, '17', { only: 'f', ...B, ...L }), hi('15', 2, 572, 972, '15', { only: 'f', ...L }),
  hi('5', 2, 1055, 800, '5', R), hi('7', 2, 1035, 857, '7', { only: 'f', ...R }), hi('9', 2, 977, 926, '9', { only: 'f', ...B, ...R }), hi('11', 2, 927, 972, '11', { only: 'f', ...R }),
  hs('nm', 2, 672, 1015, 'ネット裏・15通路の側', 'behind home plate, aisle 15 side', '15通路側', 'Aisle 15 side', { only: 'm' }), hs('nw', 2, 835, 1015, 'ネット裏・11通路の側', 'behind home plate, aisle 11 side', '11通路側', 'Aisle 11 side', { only: 'm', ...W }),
  hs('g4', 2, 716, 1120, '3ゲートと4ゲートの間', 'between Gates 3 and 4', '3・4ゲート間', 'Gate 3-4', { only: 'f', ...B, ...U }), hs('g3', 2, 783, 1120, '3ゲートと4ゲートの間', 'between Gates 3 and 4', '3・4ゲート間', 'Gate 3-4', { only: 'm', ...B }),
  hs('g11', 2, 312, 752, '11ゲートの近く', 'near Gate 11', '11ゲート', 'Gate 11', B), hs('bay', 2, 1235, 752, 'BAY SIDE ENTRANCE（1塁側）の近く', 'near the Bay Side Entrance (1st-base side)', 'BAY SIDE', 'Bay Side', { ...W, ...B }),
  hs('wl', 3, 357, 565, 'レフトウィング席の外野側', 'Wing Star Side, outfield end', 'レフトウィング', 'Wing Star', { only: 'f', ...W, ...B, ...U }), hs('wlm', 3, 335, 763, 'レフトウィング席の内野側', 'Wing Star Side, infield end', 'レフトウィング', 'Wing Star', { only: 'm', ...B }),
  hs('wrm', 3, 1163, 568, 'ライトウィング席', 'Wing Bay Side', 'ライトウィング', 'Wing Bay', { only: 'm', ...B, ...U }), hs('wr', 3, 1175, 630, 'ライトウィング席', 'Wing Bay Side', 'ライトウィング', 'Wing Bay', { only: 'f', ...W, ...B }), hi('13', 3, 705, 995, '13'),
  hi('20', 4, 446, 772, '20', { only: 'f', ...B, ...R }), hi('18', 4, 528, 915, '18', { only: 'm', ...B, ...U }), hi('16', 4, 633, 982, '16', { only: 'f', ...B, ...U }),
  hi('10', 4, 867, 982, '10', { only: 'f', ...B, ...U }), hi('8', 4, 971, 915, '8', { only: 'm', ...U }), hi('6', 4, 1054, 772, '6', { only: 'f', ...B, ...L }),
];

/* ───── GMOアリーナさいたま（旧・さいたまスーパーアリーナ）。
   点は公式の「スタジアムモード」の図。公式の印は3つ＝トイレ／バリアフリートイレ・トイレ／オストメイト対応バリアフリートイレ・トイレ。地下1階（駐車場）の1か所は、駐車場が工事で閉まっているので入れない ───── */
const sa = maker(ARENA.ssa);
const ssa: FloorToilet[] = [
  sa('s1', 1, 478, 114, 'S1ゲートの近く', 'near Gate S1', 'S1ゲート', 'Gate S1', { ...WO, ...U }), sa('e1', 1, 445, 197, '東側・S1ゲート寄り', 'east side, toward Gate S1', '東側 1', 'East 1', R), sa('e2', 1, 447, 244, '東側・S2ゲート寄り', 'east side, toward Gate S2', '東側 2', 'East 2', R),
  sa('se', 1, 396, 356, '授乳室の近く（南側）', 'near the nursing room (south side)', '授乳室の近く', 'Nursing room', L), sa('ex', 1, 468, 396, '展示ホールの近く', 'near the exhibition hall', '展示ホール', 'Exhibition', { ...WO, ...R }),
  sa('nw', 1, 104, 177, '西側・北寄り', 'west side, north', '西側 北', 'West N', W), sa('sw', 1, 133, 347, '西側・南寄り', 'west side, south', '西側 南', 'West S', W),
  sa('b', 2, 252, 92, '北側（Bゲートの側）', 'north side (Gate B side)', '北側', 'North', { ...WO, ...U }), sa('n', 2, 153, 128, '北側・西寄り', 'north side, west', '北側 西寄り', 'North-west'), sa('nw', 2, 76, 128, '北西のかど', 'north-west corner', '北西', 'NW corner', { ...W, ...U }),
  sa('c1', 2, 469, 182, '東側（Cゲートの側）・北寄り', 'east side (Gate C side), north', 'Cゲート側 北', 'Gate C side N', R), sa('c2', 2, 476, 266, '東側（Cゲートの側）・南寄り', 'east side (Gate C side), south', 'Cゲート側 南', 'Gate C side S', R),
  sa('w', 2, 12, 268, '西のはし', 'far west end', '西のはし', 'Far west'), sa('w1', 2, 85, 224, '西側・北寄り', 'west side, north', '西側 北', 'West N', { ...W, ...R }), sa('w2', 2, 98, 308, '西側・南寄り', 'west side, south', '西側 南', 'West S', { ...W, ...R }),
  sa('sw', 2, 85, 387, '南西のかど', 'south-west corner', '南西', 'SW corner', { ...W }), sa('s', 2, 174, 381, '南側・西寄り', 'south side, west', '南側 西寄り', 'South-west'), sa('a', 2, 286, 388, '南側（Aゲートの側）', 'south side (Gate A side)', '南側', 'South', WO),
  sa('e', 3, 498, 144, '東側・北寄り', 'east side, north', '東側 北', 'East N', L), sa('ew', 3, 512, 268, '東側・南寄り', 'east side, south', '東側 南', 'East S', { ...WO, ...L }),
  sa('e1', 4, 512, 141, '東側・北寄り', 'east side, north', '東側 北', 'East N', L), sa('e2', 4, 522, 243, '東側・南寄り', 'east side, south', '東側 南', 'East S', L),
  sa('n1', 4, 75, 193, 'Nゲートの近く・北側', 'near Gate N, north side', 'Nゲート 北', 'Gate N (north)', { ...WO, ...U }), sa('n2', 4, 84, 264, 'Nゲートの近く・南側', 'near Gate N, south side', 'Nゲート 南', 'Gate N (south)'),
  sa('nw', 5, 107, 128, '西側・北寄り', 'west side, north', '西側 北', 'West N', R), sa('e', 5, 521, 168, '東側', 'east side', '東側', 'East', L), sa('sw', 5, 135, 311, '西側・南寄り', 'west side, south', '西側 南', 'West S', R),
];

/* ───── 日本武道館（公式サイトに図は無い。館内に掲示されている1階・2階の案内図の写真から・運営者が送ってくれた 2026-12-27）。地下・3階席のトイレは確かめられないので入れない ───── */
const bd = maker(ARENA.budokan);
const budokan: FloorToilet[] = [
  bd('ne', 1, 915, 985, '北東の階段の横', 'north-east, by the stairs', '北東', 'North-east', { ...WO, ...R }), bd('se', 1, 922, 1712, '南東の階段の横', 'south-east, by the stairs', '南東', 'South-east', R), bd('sw', 1, 190, 1712, '南西の階段の横', 'south-west, by the stairs', '南西', 'South-west', L),
  bd('wf', 2, 111, 1195, '西ロビーの北側', 'West Lobby, north side', '西の北側', 'West N', { only: 'f', os: true, ...R }), bd('wm', 2, 111, 1383, '西ロビーの南側', 'West Lobby, south side', '西の南側', 'West S', { only: 'm', os: true, ...R }),
  bd('ef', 2, 995, 1195, '東ロビーの北側', 'East Lobby, north side', '東の北側', 'East N', { only: 'f', ...L }), bd('em', 2, 995, 1383, '東ロビーの南側', 'East Lobby, south side', '東の南側', 'East S', { only: 'm', ...L }),
  bd('sm', 2, 457, 1732, '南ロビーの西側', 'South Lobby, west side', '南の西側', 'South W', { only: 'm', ...U }), bd('sf', 2, 649, 1732, '南ロビーの東側', 'South Lobby, east side', '南の東側', 'South E', { only: 'f', ...U }),
];

/* ───── TOYOTA ARENA TOKYO（公式のフロアマップの3〜5階・2026-12-28 に確認）。スイートエリアの中は図にも無いので入れない ───── */
const ty = maker(ARENA.toyota);
const tg = (id: string, f: number, x: number, y: number, n: string, o: Opt = {}) => ty(id, f, x, y, `${n}番の近く`, `near ${n.replace('・', '/')}`, `${n}番`, n.replace('・', '/'), o);
const toyota: FloorToilet[] = [
  tg('u304', 3, 443, 455, '304・305', { share: true, ...R }), tg('u320', 3, 1357, 455, '319・320', { share: true, ...L }),
  tg('f307', 3, 450, 775, '307・308', { only: 'f', ...R }), tg('f316', 3, 1350, 775, '316・317', { only: 'f', ...L }),
  tg('m308', 3, 495, 858, '308・309', { only: 'm', ...L }), tg('m315', 3, 1305, 858, '315・316', { only: 'm', ...R }),
  tg('w309', 3, 538, 922, '309', { multi: true, ...L }), tg('w315', 3, 1262, 922, '315', { multi: true, ...R }),
  tg('f309', 3, 640, 958, '309・310', { only: 'f' }), tg('f314', 3, 1160, 958, '314・315', { only: 'f' }),
  tg('m403', 4, 567, 190, '403・404', { only: 'm', ...U }), tg('m421', 4, 1233, 190, '420・421', { only: 'm', ...U }),
  tg('f405', 4, 353, 400, '404・405', { only: 'f', ...L }), tg('f419', 4, 1447, 400, '419・420', { only: 'f', ...R }),
  tg('w406', 4, 328, 572, '406', { multi: true, ...L }), tg('w418', 4, 1472, 572, '418', { multi: true, ...R }),
  tg('m409', 4, 385, 922, '408・409', { only: 'm', ...L }), tg('f409', 4, 455, 1002, '409・410', { only: 'f', ...L }), tg('f415', 4, 1358, 990, '414・415', { only: 'f', ...R }),
  tg('w414', 4, 1132, 1103, '413・414', { multi: true }), tg('m414', 4, 1202, 1088, '414', { only: 'm', ...R }),
  ty('w', 5, 412, 1032, 'スカイラウンジの左の奥', 'left end of the Sky Lounge', 'ラウンジの奥', 'Lounge end', { multi: true, ...L }), ty('f', 5, 461, 1076, 'スカイラウンジの左', 'left of the Sky Lounge', 'ラウンジの左', 'Lounge left', { only: 'f', ...L }), ty('m', 5, 520, 1112, 'スカイラウンジの左・エレベーター寄り', 'left of the Sky Lounge, by the elevator', 'エレベーター寄り', 'By elevator', { only: 'm' }),
];

/* ───── みずほPayPayドーム福岡（公式のデジタルマップ platinumaps の1〜6階。運営者がスマホの画面を送ってくれた・2026-12-28）。
   となり合う男女は1つに。黒い車いすの印＝多目的。26・27と30・31の男子の横の黒い印は、意味が確かめられないので書かない ───── */
const pp = maker(ARENA.paypay);
const pa = (id: string, x: number, y: number, n: string, o: Opt = {}) => pp(id, 3, x, y, `${n}通路の近く`, `near aisles ${n.replace('・', '/')}`, `${n}通路`, `Aisles ${n.replace('・', '/')}`, o);
const pg = (n: number, x: number, y: number, wx: number, wy: number, o: Opt, wo: Opt) => [pp(`g${n}`, 3, x, y, `${n}ゲートの近く`, `near Gate ${n}`, `${n}ゲート`, `Gate ${n}`, { only: 'f', ...o }), pp(`w${n}`, 3, wx, wy, `${n}ゲートの近く`, `near Gate ${n}`, `${n}ゲート ♿`, `Gate ${n} ♿`, { multi: true, ...wo })];
const pz = (id: string, x: number, y: number, z: string, o: Opt = {}) => pp(id, 2, x, y, `駐車場 ${z}ゾーン`, `parking, Zone ${z}`, `${z}ゾーン`, `Zone ${z}`, o);
const box56 = (f: number) => {
  const b = (id: string, x: number, y: number, ja: string, en: string, o: Opt = {}) => pp(id, f, x, y, ja, en, ja.replace('ネット裏の', 'ネット裏・') + (o.multi ? ' ♿' : ''), en.replace('behind home plate, ', 'Home ').replace(' side', '').replace(/^./, (c) => c.toUpperCase()) + (o.multi ? ' ♿' : ''), o);
  return [
    b('rf', 246, 722, 'ライト側', 'right field'), b('wrf', 206, 760, 'ライト側', 'right field', { multi: true, ...L }), b('1b', 493, 678, '1塁側', '1st-base side'), b('h1', 771, 825, 'ネット裏の1塁寄り', 'behind home plate, 1st-base side', L),
    b('h3', 762, 1224, 'ネット裏の3塁寄り', 'behind home plate, 3rd-base side', L), b('3b', 437, 1358, '3塁側', '3rd-base side', U), b('lf', 200, 1270, 'レフト側', 'left field'), b('wlf', 163, 1232, 'レフト側', 'left field', { multi: true, ...L }),
  ];
};
const F = { only: 'f' } as const, M = { only: 'm' } as const;
const paypay: FloorToilet[] = [
  pp('rf', 1, 256, 858, 'グラウンドのライト側の奥', 'behind right field', 'ライト側の奥', 'Right field', L), pp('lf', 1, 249, 1069, 'グラウンドのレフト側の奥', 'behind left field', 'レフト側の奥', 'Left field', L),
  pz('e', 300, 703, 'E'), pz('f', 763, 840, 'F'), pz('c', 751, 1176, 'C'), pz('d', 241, 1257, 'D'),
  pa('1', 356, 675, '1・2', U), pa('5', 581, 690, '5・6', { ...F, ...U }), pa('6', 633, 713, '6・7', R), pa('9', 748, 830, '9・10', { ...F, ...L }), pa('10', 773, 881, '10・11', L),
  pa('14', 762, 1110, '14・15', { ...F, ...L }), pa('15', 738, 1150, '15・16', { ...F, ...L }), pa('18', 600, 1270, '18・19', U), pa('19', 543, 1289, '19・20', F), pa('23', 293, 1274, '23・24'), pa('24', 239, 1240, '24・25', { ...F, ...R }),
  pa('26', 133, 1125, '26・27', { ...M, ...R }), pa('27', 102, 1038, '27・28', { ...F, ...R }), pa('29', 131, 848, '29・30', { ...F, ...R }), pa('30', 176, 780, '30・31', { ...M, ...R }), pa('32', 303, 694, '32・1', F),
  ...pg(2, 785, 800, 757, 762, R, R), ...pg(4, 680, 1282, 642, 1304, R, {}), ...pg(7, 48, 951, 58, 912, R, R),
  pp('o8', 3, 340, 620, 'ゲートの外・1ゲートと8ゲートの間', 'outside, between Gates 1 and 8', '外・1〜8ゲート間', 'Outside G1–8', U), pp('o2', 3, 840, 862, 'ゲートの外・2ゲートと3ゲートの間', 'outside, between Gates 2 and 3', '外・2〜3間', 'Outside G2–3'),
  pp('o7', 3, 27, 1040, 'ゲートの外・6ゲートと7ゲートの間', 'outside, between Gates 6 and 7', '外・6〜7間', 'Outside G6–7'), pp('wo', 3, 174, 611, 'ゲートの外・8ゲートの前の建物', 'outside, building in front of Gate 8', '外の建物 ♿', 'Outside ♿', { multi: true, ...L }),
  pp('of', 4, 103, 911, '外野側', 'outfield side', '外野側', 'Outfield', R), pp('h1', 4, 718, 781, 'ネット裏の1塁寄り', 'behind home plate, 1st-base side', 'ネット裏・1塁寄り', 'Home 1st-base', L), pp('h3', 4, 701, 1276, 'ネット裏の3塁寄り', 'behind home plate, 3rd-base side', 'ネット裏・3塁寄り', 'Home 3rd-base', L),
  pp('hm', 4, 827, 1003, 'ネット裏', 'behind home plate', 'ネット裏', 'Home', { ...M, ...L }), pp('wh', 4, 823, 1045, 'ネット裏', 'behind home plate', 'ネット裏 ♿', 'Home ♿', { multi: true, ...L }),
  pp('w1', 4, 409, 687, '1塁側', '1st-base side', '1塁側 ♿', '1st-base ♿', { multi: true }), pp('w3', 4, 340, 1339, '3塁側', '3rd-base side', '3塁側 ♿', '3rd-base ♿', { multi: true, ...U }),
  ...box56(5), ...box56(6),
];

const day = '2026-12-26';
/* ───── ぴあアリーナMM（公式のフロアガイド。扉の番号で書く） ───── */
const pm2 = maker(ARENA.pia);
const A = { multi: true } as const;
const pia: FloorToilet[] = [
  pm2('l1w', 1, 598, 51, 'L01扉の近く', 'near door L01', 'L01', 'L01', F), pm2('l1m', 1, 473, 51, 'L02扉の近く', 'near door L02', 'L02', 'L02', M),
  pm2('pw', 1, 85, 610, 'Gate Pの近く', 'near Gate P', 'Gate P', 'Gate P', F), pm2('pm', 1, 133, 611, 'Gate Pの近く', 'near Gate P', 'Gate P', 'Gate P', M), pm2('pa', 1, 172, 592, 'Gate Pの近く・授乳室の横', 'near Gate P, by the nursing room', '多目的', 'Accessible', { ...A, os: true }),
  pm2('out', 2, 185, 682, 'Gate Pの外（館外）', 'outside Gate P', '館外', 'Outside', { ...A, os: true }),
  ...([[2, 122, 53, 111, 101, 163, 90, 117, 622], [3, 134, 66, 133, 159, 162, 128, 109, 630], [4, 157, 48, 0, 0, 162, 106, 109, 624]] as const).flatMap(([f, wx, wy, mx, my, ax, ay, mn, ms]) => [
    pm2('l15w', f, wx, wy, 'L15扉の近く', 'near door L15', 'L15', 'L15', F), ...(mx ? [pm2('l15m', f, mx, my, 'L15扉の近く', 'near door L15', 'L15', 'L15', M)] : []), pm2('l15a', f, ax, ay, 'L15扉の近く', 'near door L15', '多目的', 'Accessible', A),
    pm2('l1w', f, 915, 57, 'L01扉の近く', 'near door L01', 'L01', 'L01', F), pm2('l1m', f, 840, mn, 'L01扉の近く', 'near door L01', 'L01', 'L01', M),
    pm2('r38w', f, 916, 714, 'R38扉の近く', 'near door R38', 'R38', 'R38', F), pm2('r38m', f, 840, ms, 'R38扉の近く', 'near door R38', 'R38', 'R38', M)]),
];

/* ───── GLION ARENA KOBE（公式のフロアマップ 2025年12月時点。扉の番号で書く） ───── */
const gl = maker(ARENA.glion);
const gd = (id: string, f: number, x: number, y: number, n: string, o: Opt = {}) => gl(id, f, x, y, `扉${n}の近く`, `near door ${n}`, o.multi ? '多目的' : `扉${n}`, o.multi ? 'Accessible' : `Door ${n}`, o);
const glion: FloorToilet[] = [
  gl('w', 1, 450, 345, '入口の正面（扉101と102の間）', 'facing the entrance (between doors 101 and 102)', '入口の正面', 'Entrance', F), gd('m', 1, 278, 345, '101', { ...M, side: 'left' }), gd('a1', 1, 392, 339, '101', A), gd('a2', 1, 510, 339, '102', A),
  gd('201w', 2, 239, 74, '201', F), gd('201m', 2, 288, 155, '201', M), gd('204a', 2, 327, 347, '204', A), gd('210w', 2, 659, 74, '210', F), gd('209w', 2, 610, 147, '209', { ...F, side: 'right' }), gd('208m', 2, 610, 227, '208', { ...M, side: 'right' }), gd('207m', 2, 610, 303, '207', { ...M, side: 'right' }), gd('207a', 2, 601, 335, '207', { ...A, side: 'left' }),
  gd('501', 5, 248, 100, '501', { side: 'up' }), gd('501a', 5, 285, 100, '501', A), gd('514', 5, 646, 100, '514', { side: 'up' }), gd('514a', 5, 610, 100, '514', A),
  gd('502w', 5, 225, 163, '502', { ...F, side: 'left' }), gd('503m', 5, 225, 226, '503', { ...M, side: 'left' }), gd('504w', 5, 225, 290, '504', { ...F, side: 'left' }), gd('505w', 5, 225, 353, '505', { ...F, side: 'left' }),
  gd('513w', 5, 669, 163, '513', { ...F, side: 'right' }), gd('512m', 5, 669, 226, '512', { ...M, side: 'right' }), gd('511w', 5, 669, 290, '511', { ...F, side: 'right' }), gd('510w', 5, 669, 353, '510', { ...F, side: 'right' }),
];

/* ───── IGアリーナ（公式のフロアマップ。客席の番号・ゲートで書く。サブアリーナのトイレは入れない） ───── */
const ig = maker(ARENA.igarena);
const ib = (id: string, f: number, x: number, y: number, n: string, o: Opt = {}) => ig(id, f, x, y, `${n}の近く`, `near ${n}`, o.multi ? '多目的' : n, o.multi ? 'Accessible' : n, o);
const igarena: FloorToilet[] = [
  ig('h', 1, 637, 265, 'GATE Hの近く', 'near GATE H', 'GATE H', 'GATE H', R), ig('ha', 1, 607, 246, 'GATE Hの近く', 'near GATE H', '多目的', 'Accessible', A),
  ig('uw', 1, 706, 486, '客席の外の通路・上側', 'outer corridor, upper side', '通路 上側', 'Upper', F), ig('ua', 1, 669, 502, '客席の外の通路・上側', 'outer corridor, upper side', '多目的', 'Accessible', A),
  ig('lw', 1, 706, 590, '客席の外の通路・下側', 'outer corridor, lower side', '通路 下側', 'Lower', F), ig('la', 1, 669, 575, '客席の外の通路・下側', 'outer corridor, lower side', '多目的', 'Accessible', A),
  ig('um', 1, 567, 485, 'アリーナの横・上側', 'beside the arena floor, upper side', 'アリーナ横 上側', 'Upper', M), ig('lm', 1, 567, 594, 'アリーナの横・下側', 'beside the arena floor, lower side', 'アリーナ横 下側', 'Lower', M),
  ig('nu', 1, 249, 375, 'アリーナの左奥・上側', 'far left of the arena floor, upper side', '左奥 上側', 'Far left, upper', U), ig('nua', 1, 220, 378, 'アリーナの左奥・上側', 'far left of the arena floor, upper side', '多目的', 'Accessible', A),
  ig('nl', 1, 249, 699, 'アリーナの左奥・下側', 'far left of the arena floor, lower side', '左奥 下側', 'Far left, lower'), ig('nla', 1, 220, 701, 'アリーナの左奥・下側', 'far left of the arena floor, lower side', '多目的', 'Accessible', A),
  ig('dm', 2, 173, 264, '225の近く・デッキ側', 'near 225, deck side', 'デッキ側', 'Deck side', M), ib('225w', 2, 219, 311, '225', F), ib('220m', 2, 456, 311, '220', M), ib('220a', 2, 482, 301, '220', { ...A, side: 'up' }), ib('219a', 2, 512, 312, '219', A), ib('219w', 2, 528, 334, '219', { ...F, side: 'right' }),
  ig('sm', 2, 175, 756, '205の近く・デッキ側', 'near 205, deck side', 'デッキ側', 'Deck side', M), ib('205w', 2, 219, 704, '205', F), ib('210m', 2, 456, 706, '210', M), ib('210a', 2, 482, 713, '210', A), ib('211a', 2, 512, 705, '211', A), ib('211w', 2, 528, 681, '211', { ...F, side: 'right' }),
  ib('424', 4, 330, 90, '424'), ib('421', 4, 603, 101, '421', R), ib('421a', 4, 578, 112, '421', A), ib('425a', 4, 245, 148, '425', A), ib('414a', 4, 746, 420, '414', A), ig('st', 4, 834, 452, '413・414の外側の通路', 'outer corridor by 413–414', '413・414', '413–414'),
  ib('403', 4, 344, 814, '403'), ib('406', 4, 593, 806, '406', R), ib('406a', 4, 568, 795, '406', A), ib('402a', 4, 244, 756, '402', A),
];

/* ───── 両国国技館（相撲協会の館内図 2024年1月。向・正・東・西の扉の番号で書く） ───── */
const kg = maker(ARENA.kokugikan);
const kd = (id: string, f: number, x: number, y: number, n: string, nEn: string, o: Opt = {}) => kg(id, f, x, y, `${n}の近く`, `near ${nEn}`, o.multi ? '多目的' : n, o.multi ? 'Accessible' : nEn, o);
const FB = { ...F, ...B } as const, AB = { ...A, ...B } as const;
const kokugikan: FloorToilet[] = [
  kd('nwf', 1, 187, 136, '向1', 'Mukō 1', FB), kd('nwm', 1, 148, 188, '向1', 'Mukō 1', M), kd('nwa', 1, 105, 220, '東3', 'East 3', AB), kd('nef', 1, 697, 136, '向3', 'Mukō 3', FB), kd('nem', 1, 763, 188, '向3', 'Mukō 3', M), kd('nea', 1, 803, 220, '西1', 'West 1', AB),
  kd('swa', 1, 118, 694, '東1', 'East 1', A), kd('swf', 1, 140, 722, '正4', 'Shōmen 4', { ...FB, side: 'left' }), kd('swm', 1, 181, 767, '正4', 'Shōmen 4', { ...M, ...B }), kd('sea', 1, 799, 690, '西3', 'West 3', A), kd('sef', 1, 757, 720, '正1', 'Shōmen 1', { ...FB, side: 'right' }), kd('sem', 1, 718, 765, '正1', 'Shōmen 1', M),
  kg('hm', 1, 555, 1033, '入口のホール・総合案内の横', 'in the entrance hall, by Information', '入口ホール', 'Entrance hall', { ...M, side: 'left' }), kg('hf', 1, 587, 1033, '入口のホール・総合案内の横', 'in the entrance hall, by Information', '入口ホール', 'Entrance hall', { ...F, side: 'right' }),
  kd('nwf', 2, 1071, 195, '向1', 'Mukō 1', FB), kd('nwm', 2, 1054, 231, '向1', 'Mukō 1', { ...M, side: 'left' }), kg('nm', 2, 1338, 174, '向3と向4の間', 'between Mukō 3 and 4', '向3・4の間', 'Mukō 3–4', { ...M, side: 'left' }), kg('nf', 2, 1389, 174, '向3と向4の間', 'between Mukō 3 and 4', '向3・4の間', 'Mukō 3–4', { ...F, side: 'right' }), kd('nef', 2, 1631, 193, '向6', 'Mukō 6', FB), kd('nem', 2, 1655, 231, '向6', 'Mukō 6', { ...M, side: 'right' }),
  kg('ef', 2, 1030, 487, '東3と東4の間', 'between East 3 and 4', '東3・4の間', 'East 3–4', { ...F, side: 'right' }), kg('em', 2, 1030, 529, '東3と東4の間', 'between East 3 and 4', '東3・4の間', 'East 3–4', { ...M, side: 'right' }), kg('wf', 2, 1697, 487, '西3と西4の間', 'between West 3 and 4', '西3・4の間', 'West 3–4', { ...F, side: 'left' }), kg('wm', 2, 1697, 529, '西3と西4の間', 'between West 3 and 4', '西3・4の間', 'West 3–4', { ...M, side: 'left' }),
  kd('swf', 2, 1038, 785, '正6', 'Shōmen 6', { ...FB, side: 'left' }), kd('swm', 2, 1089, 817, '正6', 'Shōmen 6', M), kd('sef', 2, 1666, 785, '正1', 'Shōmen 1', { ...FB, side: 'right' }), kd('sem', 2, 1641, 817, '正1', 'Shōmen 1', M),
];

/* ───── 東京ドーム（館内に掲示の「東京ドーム案内図」の写真から・運営者が送ってくれたもの・2026-12-28）─────
   公式サイトの内容は使わない。図は斜めから見た絵なので、丸い図の角度（右が0・下が90＝バックネット裏）に直した＝位置は目安。外野は階の書き方が無いので「外野」（floor 98） */
const tdM = maker(ARENA.tdome);
const td = (id: string, f: number, deg: number, place: string, placeEn: string, short: string, shortEn: string, o: Opt & { r?: number } = {}) => {
  const { r = 268, ...rest } = o, a = (deg * Math.PI) / 180;
  return tdM(id, f, r * Math.cos(a), r * Math.sin(a), place, placeEn, short, shortEn, rest);
};
const tg2 = (id: string, f: number, deg: number, n: number, o: Opt & { r?: number } = {}) => td(id, f, deg, `${n}ゲートの近く`, `near Gate ${n}`, `${n}ゲート`, `Gate ${n}`, o);
const tn = (id: string, f: number, deg: number, n: string, o: Opt & { r?: number } = {}) => td(id, f, deg, `${n}番通路の近く`, `near aisle ${n.replace('〜', '–')}`, `${n}番`, n.replace('〜', '–'), o);
const FO = { only: 'f' } as const, MO = { only: 'm' } as const, AO = { multi: true } as const;
const tdome: FloorToilet[] = [
  tn('l', 1, 158, '36〜48', L), tn('w', 1, 124, '30〜32', { ...AO, ...L }), tn('30', 1, 113, '30〜32'), tn('20f', 1, 80, '20〜22', FO), tn('17m', 1, 64, '17〜19', { ...MO, ...R }), tn('r', 1, 22, '1〜13', R),
  tg2('24m', 2, 155, 24, { ...MO, ...L }), tg2('24w', 2, 143, 24, { ...AO, ...L }), tg2('23f', 2, 117, 23, FO), tg2('22f', 2, 75, 22, FO), tg2('21m', 2, 63, 21, { ...MO, ...R }), tg2('21w', 2, 43, 21, { ...AO, ...R }), tg2('20f', 2, 31, 20, { ...FO, ...R }),
  tn('49f', 98, 203, '49', { ...FO, ...L }), tn('50f', 98, 219, '50', { ...FO, ...L }), tn('51m', 98, 234, '51', { ...MO, ...L }), tn('56f', 98, 302, '56', { ...FO, ...U }), tn('57m', 98, 315, '57', { ...MO, ...R }),
  td('33i', 3, 166, '3塁側の外野寄り', '3rd base side, toward the outfield', '3塁側', '3B side', L), tg2('33', 3, 122, 33, L), tg2('30', 3, 58, 30, R), td('30i', 3, 14, '1塁側の外野寄り', '1st base side, toward the outfield', '1塁側', '1B side', R),
  td('lf', 4, 169, '3塁側の外野寄り', '3rd base side, toward the outfield', '3塁側', '3B side', { ...FO, ...L }), tg2('41m', 4, 150, 41, { ...MO, ...L }), tg2('41w', 4, 122, 41, { ...AO, ...L }), tn('8f', 4, 109, '8', FO), tg2('40m', 4, 63, 40, MO), td('rf', 4, 26, '1塁側の外野寄り', '1st base side, toward the outfield', '1塁側', '1B side', { ...FO, ...R }), td('rm', 4, 13, '1塁側の外野寄り', '1st base side, toward the outfield', '1塁側', '1B side', { ...MO, ...R }),
];

/* ───── Aichi Sky Expo（公式のフロアマップ。「ベビーチェア」はおむつ替え台ではないので書かない） ───── */
const sk = maker(ARENA.skyexpo);
const skyexpo: FloorToilet[] = [
  ...([['B', 188], ['C', 394], ['D', 609], ['E', 812], ['F', 1017]] as const).map(([n, x]) => sk(`${n.toLowerCase()}2`, 1, x, 240, `展示ホール${n}の奥（搬入口の側）`, `far end of Hall ${n} (loading side)`, `ホール${n} 奥`, `Hall ${n} far`, WO)),
  ...([['B', 122], ['C', 470], ['D', 673], ['E', 799], ['F', 1126]] as const).map(([n, x]) => sk(`${n.toLowerCase()}1`, 1, x, 624, `展示ホール${n}の手前（通路の側）`, `corridor side of Hall ${n}`, `ホール${n} 手前`, `Hall ${n} front`, n === 'D' ? W : WO)),
  sk('a', 1, 330, 694, '展示ホールAの通路の側', 'corridor side of Hall A', 'ホールA', 'Hall A', WO), sk('m1', 1, 556, 842, '会議室の奥（フードコートの側）', 'conference rooms, food court side', '会議室 奥', 'Conf. far', { ...WO, ...R }), sk('m2', 1, 556, 957, '会議室の手前（メインエントランスの側）', 'conference rooms, main entrance side', '会議室 手前', 'Conf. front', { ...WO, ...R }),
];

/* ───── 東京ガーデンシアター（公式のフロアマップ。男女の分け方は公演によって変わることがある＝公式） ───── */
const gt = maker(ARENA.gardent);
const gside = (id: string, f: number, s: 'l' | 'r', w: number[], m: number[], a: number[]) => {
  const p = s === 'l' ? 'ステージに向かって左側' : 'ステージに向かって右側', e = s === 'l' ? 'left side, facing the stage' : 'right side, facing the stage', n = s === 'l' ? '左側' : '右側', c = s === 'l' ? 'Left' : 'Right';
  return [gt(`${id}w`, f, w[0], w[1], p, e, n, c, { ...F, ...U }), gt(`${id}m`, f, m[0], m[1], p, e, n, c, { ...M, side: s === 'l' ? 'right' : 'left' }), gt(`${id}a`, f, a[0], a[1], p, e, '多機能', 'Accessible', { multi: true })];
};
const gardent: FloorToilet[] = [
  ...gside('r', 2, 'r', [1490, 861], [1486, 605], [1498, 749]), ...gside('l', 3, 'l', [572, 479], [647, 535], [588, 643]),
  ...gside('l', 4, 'l', [540, 347], [604, 438], [538, 558]), ...gside('r', 4, 'r', [1531, 345], [1567, 438], [1555, 524]),
  ...gside('l', 5, 'l', [577, 304], [648, 396], [570, 385]), ...gside('r', 5, 'r', [1455, 293], [1493, 377], [1467, 460]),
];

/* ───── 花園ラグビー場 第1グラウンド（公式の図・運営者が画面を送ってくれたもの 2026-12-29）─────
   1階の西側の奥（選手のロッカーの並び）にある2か所は、来場者が入れるか分からないので入れない */
const hzM = maker(ARENA.hanazono);
const hz = (id: string, f: number, x: number, y: number, n: string, en: string, o: Opt = {}) => hzM(id, f, x, y, n, en, o.multi ? '多目的' : n, o.multi ? 'Accessible' : en, o);
const SW = ['南スタンドの下・西寄り', 'under the South Stand, west end'] as const, SE = ['南スタンドの下・東寄り', 'under the South Stand, east end'] as const, NS = ['北スタンドの下', 'under the North Stand'] as const;
const hanazono: FloorToilet[] = [
  hz('n1', 1, 485, 818, ...NS, { ...M, side: 'up' }), hz('nw', 1, 535, 818, ...NS, { ...F, side: 'up' }), hz('n2', 1, 604, 818, ...NS, { ...M, ...R }), hz('na', 1, 578, 818, ...NS, { multi: true, side: 'up' }),
  hz('e1', 1, 651, 900, '東スタンドの下・北寄り', 'under the East Stand, north end', { ...F, ...R }), hz('e2', 1, 651, 1061, '東スタンドの下・南寄り', 'under the East Stand, south end', { ...M, ...R }),
  hz('sm', 1, 398, 1178, ...SW, { ...M, ...L }), hz('swa', 1, 422, 1196, ...SW, { multi: true }), hz('sf', 1, 664, 1174, ...SE, { ...F, ...R }), hz('sea', 1, 642, 1194, ...SE, { multi: true }),
  hz('n2a', 2, 507, 803, '北スタンド・North 2の近く', 'North Stand, near North 2', { multi: true, side: 'up' }),
  hz('w2f', 2, 410, 965, '西スタンド・West 3とWest 4のあいだ', 'West Stand, between West 3 and 4', { ...F, side: 'up' }), hz('w2a', 2, 387, 965, '西スタンド・West 3とWest 4のあいだ', 'West Stand, between West 3 and 4', { multi: true, ...L }),
  hz('w2m', 2, 410, 1033, '西スタンド・West 2の近く', 'West Stand, near West 2', M), hz('w2b', 2, 387, 1033, '西スタンド・West 2の近く', 'West Stand, near West 2', { multi: true, ...L }),
  hz('w3f', 3, 410, 959, '西スタンド・West 8の近く', 'West Stand, near West 8', { ...F, side: 'up' }), hz('w3m', 3, 410, 1061, '西スタンド・West 6とWest 7のあいだ', 'West Stand, between West 6 and 7', M), hz('w3a', 3, 377, 1000, '西スタンド・エレベーターの近く', 'West Stand, near the elevator', { multi: true, ...L }),
];

export const ARENAS: Floor[] = [
  { key: 'skyexpo', venue: 'Aichi Sky Expo', en: 'Aichi Sky Expo', prefecture: '愛知県', src: 'https://www.aichiskyexpo.com/visitors/floormap/', guide: 'https://www.aichiskyexpo.com/visitors/floormap/', checked: '2026-12-29', w: 930, h: 760, levels: [1], toilets: skyexpo },
  { key: 'gardent', venue: 'ガーデンシアター', title: '東京ガーデンシアター', en: 'Tokyo Garden Theater', prefecture: '東京都', src: 'https://www.shopping-sumitomo-rd.com/tokyo_garden_theater/visitor/floor/', guide: 'https://www.shopping-sumitomo-rd.com/tokyo_garden_theater/visitor/floor/', checked: '2026-12-29', w: 930, h: 640, levels: [2, 3, 4, 5], toilets: gardent },
  { key: 'hanazono', venue: '花園ラグビー場', title: '花園ラグビー場 第1グラウンド', en: 'Hanazono Rugby Stadium (Main Ground)', prefecture: '大阪府', src: 'https://hanazono-rugby-hos.com/', guide: 'https://hanazono-rugby-hos.com/', checked: '2026-12-29', w: 930, h: 770, levels: [1, 2, 3], toilets: hanazono },
  { key: 'tdome', venue: '東京ドーム', en: 'Tokyo Dome', prefecture: '東京都', src: 'https://www.tokyo-dome.co.jp/dome/', guide: 'https://www.tokyo-dome.co.jp/dome/', posted: '運営者が送った写真', checked: '2026-12-28', w: 930, h: 800, levels: [1, 2, 98, 3, 4], first: 2, toilets: tdome },
  { key: 'vantelin', venue: 'バンテリンドーム', title: 'バンテリンドーム ナゴヤ', en: 'Vantelin Dome Nagoya', prefecture: '愛知県', src: 'https://www.nagoya-dome.co.jp/guidemap.php', guide: 'https://www.nagoya-dome.co.jp/guidemap.php', checked: day, w: 930, h: 800, levels: [2, 3, 4, 5], toilets: vantelin },
  { key: 'yokoari', venue: '横浜アリーナ', en: 'Yokohama Arena', prefecture: '神奈川県', src: 'https://www.yokohama-arena.co.jp/floormap/2f.html', guide: 'https://www.yokohama-arena.co.jp/floormap/2f.html', checked: day, w: 930, h: 800, levels: [1, 2, 3], toilets: yokoari },
  { key: 'karena', venue: 'Kアリーナ横浜', en: 'K-Arena Yokohama', prefecture: '神奈川県', src: 'https://k-arena.com/floor', guide: 'https://k-arena.com/floor', checked: day, w: 930, h: 660, levels: [1, 3, 4, 5, 7], toilets: karena },
  { key: 'osakajo', venue: '大阪城ホール', en: 'Osaka-jo Hall', prefecture: '大阪府', src: 'https://www.osaka-johall.com/floorguide/', guide: 'https://www.osaka-johall.com/floorguide/', checked: day, w: 930, h: 690, levels: [1, 2], toilets: osakajo },
  { key: 'escon', venue: 'エスコンフィールド', title: 'エスコンフィールド HOKKAIDO', en: 'ES CON FIELD HOKKAIDO', prefecture: '北海道', src: 'https://www.hkdballpark.com/pdf/floormap.pdf', guide: 'https://www.hkdballpark.com/pdf/floormap.pdf', checked: day, w: 930, h: 890, levels: [1, 2, 3], toilets: escon },
  { key: 'ajinomoto', venue: '味の素スタジアム', en: 'Ajinomoto Stadium', prefecture: '東京都', src: 'https://www.ajinomotostadium.com/seat/', guide: 'https://www.ajinomotostadium.com/seat/', checked: day, w: 930, h: 780, levels: [99], toilets: ajinomoto },
  { key: 'bigsight', venue: 'ビッグサイト', title: '東京ビッグサイト', en: 'Tokyo Big Sight', prefecture: '東京都', src: 'https://www.bigsight.jp/visitor/floormap/', guide: 'https://www.bigsight.jp/visitor/floormap/', checked: day, w: 960, h: 760, levels: [1, 2, 3, 4, 6, 7, 8], toilets: bigsight },
  { key: 'ariake', venue: '有明アリーナ', en: 'Ariake Arena', prefecture: '東京都', src: 'https://ariake-arena.tokyo/floor/', guide: 'https://ariake-arena.tokyo/floor/', checked: day, w: 930, h: 840, levels: [1, 2, 3, 4], toilets: ariake },
  // リンクはトップページへ・「名古屋市国際展示場」と書く、が会場の決まり
  { key: 'portmesse', venue: 'ポートメッセ', title: 'ポートメッセなごや', en: 'Port Messe Nagoya', prefecture: '愛知県', src: 'https://portmesse.com/', guide: 'https://portmesse.com/', checked: day, w: 930, h: 1010, levels: [1, 2], toilets: portmesse },
  { key: 'kitamesse', venue: '北九州メッセ', en: 'Kitakyushu Messe', prefecture: '福岡県', src: 'https://hello-kitakyushu.or.jp/messe/detail/', guide: 'https://hello-kitakyushu.or.jp/messe/detail/', checked: '2026-12-27', w: 930, h: 900, levels: [1], toilets: kitamesse },
  { key: 'marinemesse', venue: 'マリンメッセ福岡A館', en: 'Marine Messe Fukuoka Hall A', prefecture: '福岡県', src: 'https://www.marinemesse.or.jp/messe/facilities', guide: 'https://www.marinemesse.or.jp/messe/facilities', checked: day, w: 930, h: 940, levels: [1, 2], toilets: marinemesse },
  { key: 'koshien', venue: '甲子園球場', title: '阪神甲子園球場', en: 'Hanshin Koshien Stadium', prefecture: '兵庫県', src: 'https://koshien.hanshin.co.jp/stadium_guide/map.html', guide: 'https://koshien.hanshin.co.jp/stadium_guide/map.html', checked: '2026-12-27', w: 930, h: 830, levels: [1, 2, 3], toilets: koshien },
  { key: 'hamasta', venue: '横浜スタジアム', en: 'Yokohama Stadium', prefecture: '神奈川県', src: 'https://www.yokohama-stadium.co.jp/sta-map/', guide: 'https://www.yokohama-stadium.co.jp/sta-map/', checked: '2026-12-27', w: 960, h: 820, levels: [1, 2, 3, 4], toilets: hamasta },
  { key: 'ssa', venue: 'GMOアリーナさいたま', en: 'GMO Arena Saitama', prefecture: '埼玉県', src: 'https://arena.gmo/floor_map/stadium.html', guide: 'https://arena.gmo/floor_map/stadium.html', checked: '2026-12-27', w: 930, h: 760, levels: [1, 2, 3, 4, 5], toilets: ssa },
  { key: 'budokan', venue: '日本武道館', en: 'Nippon Budokan', prefecture: '東京都', src: 'https://www.nipponbudokan.or.jp/', guide: 'https://www.nipponbudokan.or.jp/', posted: 'https://trend-dogman.com/nipponbudokan/', checked: '2026-12-27', w: 930, h: 730, levels: [1, 2], toilets: budokan },
  { key: 'toyota', venue: 'TOYOTA ARENA TOKYO', en: 'TOYOTA ARENA TOKYO', prefecture: '東京都', src: 'https://www.toyota-arena-tokyo.jp/about-the-arena/main-arena/floor-map/', guide: 'https://www.toyota-arena-tokyo.jp/about-the-arena/main-arena/floor-map/', checked: '2026-12-28', w: 930, h: 760, levels: [3, 4, 5], toilets: toyota },
  { key: 'paypay', venue: 'PayPayドーム', title: 'みずほPayPayドーム福岡', en: 'Mizuho PayPay Dome Fukuoka', prefecture: '福岡県', src: 'https://www.softbankhawks.co.jp/stadium/shop.html', guide: 'https://platinumaps.jp/d/mizuho-paypaydome', checked: '2026-12-28', w: 930, h: 890, levels: [1, 2, 3, 4, 5, 6], first: 3, toilets: paypay },
  { key: 'pia', venue: 'ぴあアリーナ', title: 'ぴあアリーナMM', en: 'PIA ARENA MM', prefecture: '神奈川県', src: 'https://pia-arena-mm.jp/floor/index.html', guide: 'https://pia-arena-mm.jp/floor/index.html', checked: '2026-12-28', w: 930, h: 860, levels: [1, 2, 3, 4], toilets: pia },
  { key: 'glion', venue: 'GLION ARENA', title: 'GLION ARENA KOBE', en: 'GLION ARENA KOBE', prefecture: '兵庫県', src: 'https://www.totteikobe.jp/map/arena/', guide: 'https://www.totteikobe.jp/map/arena/', checked: '2026-12-28', w: 930, h: 620, levels: [1, 2, 5], toilets: glion },
  { key: 'igarena', venue: 'IGアリーナ', en: 'IG Arena', prefecture: '愛知県', src: 'https://www.ig-arena.jp/floor/', guide: 'https://www.ig-arena.jp/floor/', checked: '2026-12-28', w: 930, h: 880, levels: [1, 2, 4], toilets: igarena },
  { key: 'kokugikan', venue: '国技館', title: '両国国技館', en: 'Ryōgoku Kokugikan', prefecture: '東京都', src: 'https://www.sumo.or.jp/pdf/honbasho/kansen/tokyo/kannai_map.pdf', guide: 'https://www.sumo.or.jp/pdf/honbasho/kansen/tokyo/kannai_map.pdf', checked: '2026-12-28', w: 930, h: 960, levels: [1, 2], toilets: kokugikan },
];
