import { ARENA } from './venueFloorArenas';
import { NS } from './venueFloorNissan';
import { kk } from './venueFloorKokuritsu';
import { SD } from './venueFloorSapporo';

/**
 * 会場の出口（ゲート）の場所（運営者の依頼・モックで決定 2026-12-31・v24.9）。館内図にもう書いてあるゲートだけ＝公式の名前と場所が分かる会場だけ。
 * 建物の中の扉（有明の1〜33番・大阪城ホールの入口1〜6・甲子園の号門など、外への出口と言い切れないもの）は入れない。出口が1つしか分からない会場も入れない（帰りの混雑の「会場の出口」だけ）。
 * name＝投稿の保存（goods_reports の shop「q:out:名前」）と画面の名前。変えると前の投稿とつながらなくなる
 */
export type FloorExit = { name: string; short: string; floor: number; x: number; y: number };
type Row = [name: string, floor: number, x: number, y: number, short?: string];
const make = (rows: Row[]): FloorExit[] => rows.map(([name, floor, x, y, s]) => ({ name, floor, x: Math.round(x), y: Math.round(y), short: s ?? name.replace(/ゲート$/, '').replace(/^Gate /, '') }));
/** 公式の図の点（ARENA の fit で館内図に合わせる） */
const arena = (key: keyof typeof ARENA, rows: Row[]) => { const v = ARENA[key]; return make(rows.map(([n, f, x, y, s]) => { const a = v.fit[f]; return [n, f, v.cx + (x - a.ox) * a.k, v.cy + (y - a.oy) * a.k, s]; })); };
const nums = (f: number, l: [number, number, number][]): Row[] => l.map(([n, x, y]) => [`${n}ゲート`, f, x, y]);
/** 東京ドーム：角度（右が0・下が90）。図の札と同じ場所 */
const td = (f: number, l: [number, number][]): Row[] => l.map(([n, d]) => [`${n}ゲート`, f, 334 * Math.cos((d * Math.PI) / 180), 334 * Math.sin((d * Math.PI) / 180)]);

export const EXITS: Record<string, FloorExit[]> = {
  tdome: arena('tdome', [...td(2, [[20, 14], [21, 53], [22, 90], [23, 129], [24, 168]]), ...td(98, [[11, 194], [25, 290]]), ...td(3, [[30, 49], [33, 131]]), ...td(4, [[40, 44], [41, 137]])]),
  vantelin: arena('vantelin', nums(2, [[1, 683, 1350], [2, 130, 1030], [3, 130, 410], [4, 548, 85], [5, 683, 66], [6, 818, 85], [7, 1236, 410], [8, 1236, 1030]])),
  paypay: arena('paypay', nums(3, [[1, 478, 606], [2, 800, 716], [3, 880, 985], [4, 757, 1318], [5, 404, 1392], [6, 105, 1262], [7, 3, 975], [8, 215, 680]])),
  hamasta: arena('hamasta', [...nums(1, [[7, 492, 440], [8, 1021, 440]]), ...nums(2, [[1, 1146, 893], [2, 1036, 1057], [3, 931, 1131], [4, 568, 1131], [5, 463, 1057], [6, 396, 978], [9, 1215, 640], [10, 1150, 519], [11, 299, 693], [12, 323, 578]])]),
  ajinomoto: arena('ajinomoto', [['バック1ゲート', 99, 620, 78], ['バック2ゲート', 99, 427, 78], ['バック3ゲート', 99, 238, 78], ['メイン2〜4ゲート', 99, 427, 712], ['北1ゲート', 99, 65, 215], ['北2ゲート', 99, 65, 560], ['南1ゲート', 99, 790, 560], ['南2ゲート', 99, 790, 215]]),
  ssa: arena('ssa', [['Aゲート', 2, 500, 452], ['Bゲート', 2, 500, 62], ['Cゲート', 2, 576, 240], ['S1ゲート', 1, 585, 114], ['S2ゲート', 1, 585, 270], ['Wゲート', 1, 215, 440], ['Nゲート', 4, 20, 228]]),
  pia: arena('pia', [['Gate A', 1, 440, 752], ['Gate P', 1, 113, 765], ['Gate I', 2, 480, 768], ['Gate P（2階）', 2, 100, 600, 'P']]),
  glion: arena('glion', [['Infosys GATE', 1, 450, 408, 'Infosys'], ['micware GATE', 2, 180, 262, 'micware'], ['TOTTEI PARK GATE', 2, 712, 262, 'TOTTEI PARK']]),
  igarena: arena('igarena', [['GATE A', 2, 775, 730, 'A'], ['GATE B', 2, 790, 510, 'B'], ['GATE C', 2, 775, 290, 'C'], ['GATE F', 1, 850, 335, 'F'], ['GATE G', 1, 840, 270, 'G'], ['GATE H', 1, 745, 205, 'H']]),
  gardent: arena('gardent', [['アリーナゲート', 2, 1385, 875], ['バルコニーゲート', 3, 1375, 480]]),
  escon: arena('escon', [['F NEOBANK GATE', 1, 1140, 775, 'F NEOBANK'], ['Fulltech GATE', 1, 1508, 1190, 'Fulltech'], ['リポビタン GATE', 1, 1852, 425, 'リポビタン'], ['Coca-Cola GATE', 2, 882, 610, 'Coca-Cola']]),
  nissan: make((([['東', 0, -216], ['西', 0, 216], ['北', -225, 0], ['南', 225, 0]]) as const).map(([n, x, y]) => [`${n}ゲート`, 4, NS.x + x * NS.k, NS.y + y * NS.k])),
  sapporo: make([['北ゲート', 1, SD.x - 420, SD.y - 252], ['南ゲート', 1, SD.x + 425, SD.y - 198], ['西ゲート', 1, SD.x, SD.y + 392], ['東ゲート', 2, SD.x, SD.y - 352]]),
  kokuritsu: make((([['A 千駄ケ谷門', 198, 585, 'A'], ['B', 334, 920, 'B'], ['C 中央門', 763, 1030, 'C'], ['D', 1190, 920, 'D'], ['E 外苑門', 1328, 585, 'E'], ['F', 1190, 268, 'F'], ['G 青山門', 763, 92, 'G'], ['H', 334, 268, 'H']]) as const).map(([n, x, y, s]) => [/門/.test(n) ? n : `${n}ゲート`, 1, ...kk(x, y), s])),
};

/** 全体を見ているとき、近いゲートの札が重ならない・枠からはみ出さないように、少しずつ離す（dx・dy＝画面の上のずれ。寄ると本当の位置）。W・H＝図の大きさ */
export function spreadExits<T extends FloorExit & { w: number }>(list: T[], k: number, W: number, H: number): (T & { dx: number; dy: number })[] {
  const l = list.map((g) => ({ ...g, dx: 0, dy: 0 }));
  for (let n = 0; n < 150; n++) {
    for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
      const a = l[i], b = l[j], x = b.x * k + b.dx - a.x * k - a.dx, y = b.y * k + b.dy - a.y * k - a.dy, ox = (a.w + b.w) / 2 + 3 - Math.abs(x), oy = 47 - Math.abs(y);
      if (ox <= 0 || oy <= 0) continue;
// 押す向きは、本当の位置の並びのまま（横に並ぶゲートは横へ）
      const tx = b.x - a.x, ty = b.y - a.y;
      if (Math.abs(ty * k) < 15 || (ox < oy && Math.abs(tx * k) > 15)) { const s = ((tx < 0 ? -1 : 1) * ox) / 6; a.dx -= s; b.dx += s; } else { const s = ((ty < 0 ? -1 : 1) * oy) / 6; a.dy -= s; b.dy += s; }
    }
    for (const g of l) {
      const x = g.x * k + g.dx, y = g.y * k + g.dy;
      g.dx += Math.max(g.w / 2, Math.min(W * k - g.w / 2, x)) - x; g.dy += Math.max(33, Math.min(H * k - 16, y)) - y;
    }
  }
  return l;
}
