/**
 * 席の図（運営者の依頼・見本で決定 2026-12-31・v25.3）：自分の席のあたりを押して選ぶ・色で見え方を出す。
 * イベナウで描いた簡単な形（公式の座席表は写さない）。1席ずつではなく「1階・3塁側・後ろのほう」くらいの大きさ。画面でも使うので、会場の見分け（lib/seatView.ts）とは分ける。
 * dome＝野球場（下がバックネット裏・ステージの場所は公演で変わるので書かない）／horse＝ステージを上にしたコの字／fan＝ステージを上にした扇形。
 */
export type SeatArea = { name: string; /** 前後の分け方：1＝分けない・2＝前と後ろ・3＝前・真ん中・後ろ */ rows: 1 | 2 | 3 };
export type SeatPlan = { kind: 'dome' | 'horse' | 'fan'; /** 先頭は床の席 */ areas: SeatArea[] };
type Arc = { t: 'arc'; a: number; z: number; r0: number; r1: number };
type Rect = { t: 'rect'; x: number; y: number; w: number; h: number };
export type SeatCell = { key: string; area: string; side: string; depth: string; name: string; s: Arc | Rect };
export type SeatLabel = { x: number; y: number; text: string; size: number };
export type SeatDrawing = { cx: number; cy: number; box: [number, number, number, number]; cells: SeatCell[]; labels: SeatLabel[]; stage: [number, number, number, number] | null };

export const FLAT_SIDES = ['左寄り', '中央', '右寄り'];
const BALL = ['1塁側（外野寄り）', '1塁側', 'バックネット裏', '3塁側', '3塁側（外野寄り）'];
const HORSE = ['右側（ステージ寄り）', '右側', '正面', '左側', '左側（ステージ寄り）'];
const DEPTH = { 1: [''], 2: ['前のほう', '後ろのほう'], 3: ['前のほう', '真ん中', '後ろのほう'] } as const;
export const OUTFIELD = '外野';
export const cellKey = (c: { area: string; side: string; depth: string }) => [c.area, c.side, c.depth].join('|');
/** 前の言い方（v25.2 まで）で入った左右を、図の言い方にそろえる */
export const sideNow = (s: string) => ({ ステージに向かって左: '左側', ステージに向かって右: '右側' })[s] ?? s;
const rad = (d: number) => (d * Math.PI) / 180;
export const polar = (d: SeatDrawing, a: number, r: number): [number, number] => [d.cx + r * Math.cos(rad(a)), d.cy + r * Math.sin(rad(a))];

export function seatDrawing({ kind, areas }: SeatPlan): SeatDrawing {
  const [flat, ...rest] = areas, cells: SeatCell[] = [], labels: SeatLabel[] = [], GAP = 4;
  const add = (area: string, side: string, depth: string, s: Arc | Rect) => cells.push({ key: cellKey({ area, side, depth }), area, side, depth, name: [area, side, depth].filter(Boolean).join('・'), s });
  /** 階ごとの輪。r0〜r1 を、前後の数で分ける */
  const rings = (list: SeatArea[], r0: number, r1: number, cuts: number[], sides: string[], cy: number, flatFirst = false) => {
    const n = list.reduce((s, a) => s + a.rows, 0), h = (r1 - r0 - GAP * (list.length - 1)) / n;
    let r = r0;
    list.forEach((a, i) => {
      const from = r;
      for (const dep of DEPTH[a.rows]) { cuts.slice(1).forEach((z, j) => add(a.name, (flatFirst && !i ? [...FLAT_SIDES].reverse() : sides)[j], dep, { t: 'arc', a: cuts[j], z, r0: r, r1: r + h })); r += h; }
      labels.push({ x: 170, y: cy + (from + r) / 2 + 4.5, text: a.name, size: a.rows > 1 ? 12.5 : 11 });
      r += GAP;
    });
  };
  if (kind === 'fan') {
    rings(areas, 44, 236, [45, 72, 108, 135], ['右側', '正面', '左側'], 24, true);
    return { cx: 170, cy: 24, box: [0, 0, 340, 268], cells, labels, stage: [110, 6, 120, 30] };
  }
  const cx = 170, cy = 168, dome = kind === 'dome', stands = rest.filter((a) => a.name !== OUTFIELD);
  const top = dome ? cy - 22 : cy - 20, h = dome ? 20 : 19;
  DEPTH[3].forEach((dep, r) => FLAT_SIDES.forEach((side, c) => add(flat.name, side, dep, { t: 'rect', x: cx - 37.5 + c * 25, y: top + r * h, w: 25, h })));
  labels.push({ x: cx, y: top - 5, text: flat.name, size: 11 });
  if (dome) labels.push({ x: cx, y: top - 18, text: '↑ステージ側', size: 9.5 });
  rings(stands, 60, 164, [-18, 26, 66, 114, 154, 198], dome ? BALL : HORSE, cy);
  if (dome) {
    if (stands.length !== rest.length) { add(OUTFIELD, 'レフト側', '', { t: 'arc', a: 202, z: 269, r0: 60, r1: 164 }); add(OUTFIELD, 'ライト側', '', { t: 'arc', a: 271, z: 338, r0: 60, r1: 164 }); }
    labels.push({ x: 96, y: 76, text: '外野', size: 12.5 }, { x: 244, y: 76, text: '外野', size: 12.5 }, { x: 34, y: 318, text: '← 3塁側', size: 12 }, { x: 306, y: 318, text: '1塁側 →', size: 12 }, { x: cx, y: 349, text: 'バックネット裏', size: 12 });
    return { cx, cy, box: [0, 0, 340, 356], cells, labels, stage: null };
  }
  return { cx, cy, box: [0, 104, 340, 232], cells, labels, stage: [cx - 48, 109, 96, 24] };
}

/** 押した所から、いちばん近い区切り（少しずれても選べるように） */
export function nearestCell(d: SeatDrawing, x: number, y: number, only?: (c: SeatCell) => boolean): { cell: SeatCell; far: number } | null {
  const r = Math.hypot(x - d.cx, y - d.cy), base = (Math.atan2(y - d.cy, x - d.cx) * 180) / Math.PI;
  const out = (v: number, a: number, z: number) => Math.max(a - v, 0, v - z);
  let best: { cell: SeatCell; far: number } | null = null;
  for (const cell of d.cells) {
    if (only && !only(cell)) continue;
    const s = cell.s;
    const far = s.t === 'rect' ? Math.hypot(out(x, s.x, s.x + s.w), out(y, s.y, s.y + s.h)) : Math.hypot(out(r, s.r0, s.r1), r * rad(Math.min(...[base - 360, base, base + 360].map((v) => out(v, s.a, s.z)))));
    if (!best || far < best.far) best = { cell, far };
  }
  return best && best.far <= 40 ? best : null;
}
