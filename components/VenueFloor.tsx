'use client';
import type { ReactNode } from 'react';
import { FT, type Floor } from '@/lib/venueFloor';
import type { Lang } from '@/lib/i18n';

/**
 * 館内図（イベナウが四角と丸だけで描いた簡単な図。公式の図の色・形・写真は使わない）。
 * 地図とだいたい同じ向き（上が北西）で、スマホに合わせて縦長にした。トイレは spotId で、いつもの施設のシートを開く
 */
export type FloorPin = { id: number; x: number; y: number; title: string; html: string; label: string; sub: string; below?: boolean };
const VW = 360, VH = 492;
const INK = '#1b1530';

function T({ x, y, s = 11, a = 'middle', c = INK, w = 700, children }: { x: number; y: number; s?: number; a?: 'middle' | 'start' | 'end'; c?: string; w?: number; children: ReactNode }) {
  return <text x={x} y={y} fontSize={s} fontWeight={w} fill={c} textAnchor={a}>{children}</text>;
}
function R({ x, y, w, h, f = '#fff', r = 5 }: { x: number; y: number; w: number; h: number; f?: string; r?: number }) {
  return <rect x={x} y={y} width={w} height={h} rx={r} fill={f} stroke={INK} strokeWidth={1.6} />;
}

function Makuhari({ ja }: { ja: boolean }) {
  const H = 43, hall = ja ? 'ホール' : 'Hall', soft = '#4b4560';
  const tops = Array.from({ length: 8 }, (_, i) => 122 + i * H + (i >= 3 ? 8 : 0) + (i >= 6 ? 8 : 0));
  return (
    <>
      <R x={8} y={6} w={344} h={70} f="#e9ecf7" />
      <T x={225} y={24} s={11.5} w={900}>{ja ? '幕張メッセ駐車場（屋外）' : 'Messe parking lot (outdoor)'}</T>
      <rect x={0} y={88} width={VW} height={13} fill="#bcd6f5" /><T x={322} y={98} s={9} c="#3c639a">{ja ? '川' : 'River'}</T>
      <rect x={112} y={76} width={16} height={46} fill="#fff" stroke={INK} strokeWidth={1.4} />
      <T x={106} y={114} s={9} a="end" c={soft}>{ja ? '連絡橋' : 'Footbridge'}</T>
      {tops.map((y, i) => <g key={y}><R x={8} y={y} w={92} h={H} /><T x={54} y={y + 26} s={12} w={900}>{hall} {i + 1}</T></g>)}
      <R x={100} y={122} w={40} h={tops[7] + H - 122} f="#fff3c4" r={3} />
      {ja ? [...'中央モール'].map((c, i) => <T key={c} x={120} y={208 + i * 13} s={10.5}>{c === 'ー' ? '｜' : c}</T>) : <T x={120} y={236} s={9}>Mall</T>}
      <T x={120} y={ja ? 290 : 249} s={10}>{ja ? '2階' : '2F'}</T>
      <ellipse cx={193} cy={222} rx={38} ry={42} fill="#fff" stroke={INK} strokeWidth={1.6} />
      <T x={193} y={219} s={10} w={900}>{ja ? 'イベント' : 'Event'}</T><T x={193} y={232} s={10} w={900}>{ja ? 'ホール' : 'Hall'}</T>
      <R x={146} y={278} w={66} h={30} /><T x={179} y={297} s={10} w={900}>{ja ? '中央入口' : 'Entrance'}</T>
      {[9, 10, 11].map((n, i) => <g key={n}><R x={240 + i * 37} y={176} w={36} h={92} /><T x={258 + i * 37} y={218} s={8.5}>{hall}</T><T x={258 + i * 37} y={234} s={13} w={900}>{n}</T></g>)}
      <R x={240} y={268} w={110} h={20} f="#fff3c4" r={3} /><T x={267} y={281.5} s={8}>{ja ? '2階通路' : '2F'}</T>
      <R x={150} y={372} w={88} h={74} /><T x={194} y={406} s={10.5} w={900}>{ja ? '国際' : 'Conference'}</T><T x={194} y={420} s={10.5} w={900}>{ja ? '会議場' : 'Hall'}</T>
      <T x={302} y={424} s={10} c={soft}>{ja ? '海浜幕張駅は' : 'Kaihimmakuhari'}</T><T x={302} y={438} s={10} c={soft}>{ja ? 'この方向 ↘' : 'Sta. ↘'}</T>
    </>
  );
}

const DRAW: Record<string, (p: { ja: boolean }) => ReactNode> = { makuhari: Makuhari };

export default function VenueFloor({ floor, pins, lang, onPick, onClose }: { floor: Floor; pins: FloorPin[]; lang: Lang; onPick: (id: number) => void; onClose: () => void }) {
  const Draw = DRAW[floor.key];
  const ja = lang === 'ja';
  const [, mo, d] = floor.checked.split('-').map(Number);
  return (
    <>
      <div className="sheet-xbar"><button type="button" className="sheet-x" aria-label={ja ? '閉じる' : 'Close'} onClick={onClose}>✕</button></div>
      <div className="sheet-grip" />
      <h3 className="vf-title">{ja ? floor.venue : floor.en}{FT.title[lang]}</h3>
      <p className="vf-lead">{FT.lead[lang]}</p>
      <div className="vf-box">
        <svg viewBox={`0 0 ${VW} ${VH}`} aria-hidden="true">{Draw && <Draw ja={ja} />}</svg>
        {pins.map((p) => (
          <button key={p.id} type="button" className={`vf-pin${p.below ? ' below' : ''}`} style={{ left: `${(p.x / VW) * 100}%`, top: `${(p.y / VH) * 100}%` }} aria-label={p.title} onClick={() => onPick(p.id)}>
            <span dangerouslySetInnerHTML={{ __html: p.html }} /><em><b>{p.label}</b>{p.sub}</em>
          </button>
        ))}
      </div>
      <p className="vf-note">{FT.num[lang]}</p>
      <p className="vf-note">{FT.caution[lang]}</p>
      <a className="tc-link vf-src" href={floor.src} target="_blank" rel="noopener noreferrer">{FT.official[lang]} ↗</a>
      <p className="vf-note small">{FT.own[lang]}{ja ? `出典：${FT.site.ja}・${mo}/${d} 確認` : ` ${FT.site[lang]} (${mo}/${d})`}</p>
    </>
  );
}
