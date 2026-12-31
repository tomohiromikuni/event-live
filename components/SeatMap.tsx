'use client';
import { nearestCell, polar, type SeatCell, type SeatDrawing } from '@/lib/seatMap';

const INK = '#1b1530';
/** 席の図。押すと、いちばん近い区切りを返す（色のついた所だけにしぼるときは prefer） */
export default function SeatMap({ d, fill = {}, now, pin = false, label, onPick, prefer }: { d: SeatDrawing; fill?: Record<string, string>; now?: string; pin?: boolean; label: string; onPick: (c: SeatCell) => void; prefer?: (c: SeatCell) => boolean }) {
  const [bx, by, bw, bh] = d.box, sel = d.cells.find((c) => c.key === now);
  const p = (a: number, r: number) => polar(d, a, r).map((v) => v.toFixed(1)).join();
  const draw = (c: SeatCell, f: string, sw: number) => {
    const s = c.s, st = { fill: f, stroke: INK, strokeWidth: sw, strokeLinejoin: 'round' as const };
    return s.t === 'rect' ? <rect key={c.key} x={s.x} y={s.y} width={s.w} height={s.h} rx={2.5} {...st} /> : <path key={c.key} d={`M${p(s.a, s.r1)} A${s.r1},${s.r1} 0 0 1 ${p(s.z, s.r1)} L${p(s.z, s.r0)} A${s.r0},${s.r0} 0 0 0 ${p(s.a, s.r0)} Z`} {...st} />;
  };
  const mid = (c: SeatCell): [number, number] => (c.s.t === 'rect' ? [c.s.x + c.s.w / 2, c.s.y + c.s.h / 2] : polar(d, (c.s.a + c.s.z) / 2, (c.s.r0 + c.s.r1) / 2));
  function tap(e: React.MouseEvent<SVGSVGElement>) {
    const r = e.currentTarget.getBoundingClientRect(), x = bx + ((e.clientX - r.left) / r.width) * bw, y = by + ((e.clientY - r.top) / r.height) * bh;
    const near = prefer && nearestCell(d, x, y, prefer), hit = near && near.far <= 12 ? near : nearestCell(d, x, y);
    if (hit) onPick(hit.cell);
  }
  return (
    <svg className="st-map" viewBox={d.box.join(' ')} role="img" aria-label={label} onClick={tap}>
      {d.cells.map((c) => draw(c, fill[c.key] ?? '#fff', 1.1))}
      {d.stage && <><rect x={d.stage[0]} y={d.stage[1]} width={d.stage[2]} height={d.stage[3]} rx={6} fill={INK} /><text x={d.stage[0] + d.stage[2] / 2} y={d.stage[1] + d.stage[3] / 2 + 4.5} fontSize={13} fontWeight={900} fill="#fff" textAnchor="middle">ステージ</text></>}
      {sel && draw(sel, pin ? '#ffcf3f' : fill[sel.key] ?? '#fff', 3.4)}
      {d.labels.map((l) => <text key={l.text + l.x} x={l.x} y={l.y} fontSize={l.size} fontWeight={900} fill={INK} stroke="#fff" strokeWidth={3} paintOrder="stroke" textAnchor="middle">{l.text}</text>)}
      {sel && pin && <g transform={`translate(${mid(sel).join()})`}><path d="M0 0C-5 -9 -12 -13 -12 -21a12 12 0 0 1 24 0C12 -13 5 -9 0 0Z" fill="#e0245e" stroke={INK} strokeWidth={2.2} /><circle cy={-21} r={4.5} fill="#fff" /></g>}
    </svg>
  );
}
