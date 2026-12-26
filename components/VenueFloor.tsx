'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { FT, MK, MK_HALLS, type Floor } from '@/lib/venueFloor';
import type { Lang } from '@/lib/i18n';

/**
 * 館内図（イベナウが四角と丸だけで描いた図。公式の図の色・アイコン・細かい線は使わない）。
 * 建物の並び・向き・大きさの比は会場のフロアマップと同じ（公式と見比べて迷わないように・運営者の指摘 2026-12-26）。
 * 横に長いので、枠の中を指で動かす。上のボタンで行きたい所へ動く。トイレを押すと、いつもの施設のシートが開く
 */
export type FloorPin = { id: number; x: number; y: number; level: number; title: string; html: string; label: string };
const INK = '#1b1530', SOFT = '#4b4560';

function T({ x, y, s = 11, c = INK, w = 700, a = 'middle', children }: { x: number; y: number; s?: number; c?: string; w?: number; a?: 'start' | 'middle' | 'end'; children: ReactNode }) {
  return <text x={x} y={y} fontSize={s} fontWeight={w} fill={c} textAnchor={a}>{children}</text>;
}

/** 座標は施設ガイドの上の場所（MK で画面の大きさに直す） */
function Makuhari({ ja, level }: { ja: boolean; level: number }) {
  const X = MK.x, Y = MK.y;
  const box = (x0: number, y0: number, x1: number, y1: number, on: boolean, key?: string, r = 3) => (
    <rect key={key} x={X(x0)} y={Y(y0)} width={X(x1) - X(x0)} height={Y(y1) - Y(y0)} rx={r} fill={on ? '#fff' : '#efeadf'} stroke={INK} strokeWidth={1.6} strokeOpacity={on ? 1 : 0.45} />
  );
  const one = level === 1, two = level === 2, dim = (on: boolean) => (on ? INK : '#8a849b');
  const h = ja ? 'ホール' : 'Hall ';
  return (
    <>
      {/* 道路・メッセモール（目安になる外の場所） */}
      <rect x={0} y={Y(722)} width={X(1450)} height={16} fill="#dcd6c8" />
      <T x={X(1290)} y={Y(722) + 12} s={9.5} c={SOFT}>{ja ? '道路' : 'Road'}</T>
      <rect x={X(713)} y={Y(790)} width={X(795) - X(713)} height={Y(1300) - Y(790)} rx={16} fill="#e6eddd" />
      <T x={X(754)} y={Y(1040)} s={9.5} c={SOFT}>{ja ? 'メッセ' : 'Messe'}</T><T x={X(754)} y={Y(1040) + 12} s={9.5} c={SOFT}>{ja ? 'モール' : 'Mall'}</T>
      <T x={X(470)} y={Y(1230)} s={12} c={SOFT}>{ja ? '← 海浜幕張駅は この方向' : '← To Kaihimmakuhari Sta.'}</T>
      <T x={X(855)} y={18} s={10} c={SOFT}>{ja ? '↑ 海・スタジアム側' : '↑ Sea / stadium side'}</T>
      {/* 展示ホール1〜8 */}
      {MK_HALLS.map(([n, x]) => <g key={n}>{box(x, 195, x + 126, 400, one)}<T x={X(x + 63)} y={Y(287)} s={one ? 19 : 26} w={900} c={dim(one)}>{n}</T></g>)}
      {/* 中央モール（2階） */}
      <rect x={X(320)} y={Y(400)} width={X(1390) - X(320)} height={Y(476) - Y(400)} fill={two ? '#fff3c4' : '#f6f0de'} stroke={INK} strokeWidth={1.6} strokeOpacity={two ? 1 : 0.45} />
      <T x={X(two ? 1010 : 855)} y={Y(445)} s={11.5} c={dim(two)} w={900}>{ja ? '中央モール（2階）' : 'Central Mall (2F)'}</T>
      {/* 駐車場への連絡橋 */}
      <rect x={X(1390)} y={Y(452)} width={X(1462) - X(1390)} height={9} fill="#fff" stroke={INK} strokeWidth={1.2} />
      <rect x={X(1462)} y={Y(375)} width={X(1572) - X(1462)} height={Y(510) - Y(375)} rx={6} fill="#e9ecf7" stroke={INK} strokeWidth={1.6} />
      {/* 中央エントランス */}
      {box(727, 517, 858, 617, two)}<T x={X(792)} y={Y(560)} s={10.5} w={900} c={dim(two)}>{ja ? '中央' : 'Central'}</T><T x={X(792)} y={Y(560) + 13} s={10.5} w={900} c={dim(two)}>{ja ? '入口' : 'Entrance'}</T>
      {/* 幕張イベントホール */}
      <ellipse cx={X(987)} cy={Y(572)} rx={66} ry={58} fill={level < 3 ? '#fff' : '#efeadf'} stroke={INK} strokeWidth={1.6} strokeOpacity={level < 3 ? 1 : 0.45} />
      <T x={X(1125)} y={Y(655)} s={10.5} w={900} a="start">{ja ? 'イベントホール' : 'Event Hall'}</T><T x={X(1125)} y={Y(655) + 13} s={10} c={SOFT} a="start">{level < 3 ? (ja ? `${level}階` : `${level}F`) : ''}</T>
      {/* 国際会議場 */}
      {box(332, 505, 591, 670, true)}
      <T x={X(461)} y={Y(500) + 14} s={10.5} w={900}>{ja ? `国際会議場 ${level}階` : `Conference Hall ${level}F`}</T>
      {/* 展示ホール9〜11 と エスプラナード（2階） */}
      <rect x={X(881)} y={Y(817)} width={X(947) - X(881)} height={Y(1286) - Y(817)} fill={two ? '#fff3c4' : '#f6f0de'} stroke={INK} strokeWidth={1.6} strokeOpacity={two ? 1 : 0.45} />
      <T x={X(914)} y={Y(900)} s={9.5} c={dim(two)}>{ja ? '2階' : '2F'}</T><T x={X(914)} y={Y(900) + 12} s={9.5} c={dim(two)}>{ja ? '通路' : 'walk'}</T>
      {([[9, 817, 1052], [10, 1052, 1168], [11, 1168, 1286]] as const).map(([n, y0, y1]) => (
        <g key={n}>{box(947, y0, 1155, y1, one)}{one ? <T x={X(1050)} y={Y((y0 + y1) / 2) + 4} s={15} w={900}>{n}</T> : <T x={X(1050)} y={Y((y0 + y1) / 2) + 5} s={15} w={900} c={dim(false)}>{h}{n}</T>}</g>
      ))}
    </>
  );
}

const DRAW: Record<string, (p: { ja: boolean; level: number }) => ReactNode> = { makuhari: Makuhari };
/** 行きたい所へ動かすボタン（x, y は図の上の左上・level を指定すると階も切り替える） */
const JUMPS: Record<string, { ja: string; en: string; x: number; y: number; level?: number }[]> = {
  makuhari: [
    { ja: 'ホール1〜4', en: 'Halls 1–4', x: 330, y: 0, level: 1 }, { ja: 'ホール5〜8', en: 'Halls 5–8', x: 20, y: 0, level: 1 },
    { ja: 'ホール9〜11', en: 'Halls 9–11', x: 250, y: 370, level: 1 }, { ja: 'イベントホール', en: 'Event Hall', x: 240, y: 170 },
    { ja: '国際会議場', en: 'Conference', x: 0, y: 170 }, { ja: '駐車場', en: 'Parking', x: 400, y: 60 },
  ],
};

export default function VenueFloor({ floor, pins, lang, onPick, onClose }: { floor: Floor; pins: FloorPin[]; lang: Lang; onPick: (id: number) => void; onClose: () => void }) {
  const Draw = DRAW[floor.key];
  const ja = lang === 'ja';
  const [, mo, d] = floor.checked.split('-').map(Number);
  const [level, setLevel] = useState(floor.levels[0]);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.scrollTo(170, 0); }, []); // 最初は真ん中のホールから
  const lv = (n: number) => (ja ? `${n}階` : `${n}F`);
  return (
    <>
      <div className="sheet-xbar"><button type="button" className="sheet-x" aria-label={ja ? '閉じる' : 'Close'} onClick={onClose}>✕</button></div>
      <div className="sheet-grip" />
      <h3 className="vf-title">{ja ? floor.venue : floor.en}{FT.title[lang]}</h3>
      <p className="vf-lead">{FT.lead[lang]}</p>
      <div className="vf-lv" role="group" aria-label={ja ? '階' : 'Floor'}>
        {floor.levels.map((n) => (
          <button key={n} type="button" className={level === n ? 'on' : ''} aria-pressed={level === n} onClick={() => setLevel(n)}>
            {lv(n)}<small>{ja ? `${pins.filter((p) => p.level === n).length}か所` : pins.filter((p) => p.level === n).length}</small>
          </button>
        ))}
      </div>
      <div className="vf-jump">
        {(JUMPS[floor.key] ?? []).map((j) => <button key={j.ja} type="button" onClick={() => { if (j.level) setLevel(j.level); box.current?.scrollTo({ left: j.x, top: j.y, behavior: 'smooth' }); }}>{ja ? j.ja : j.en}</button>)}
      </div>
      <div className="vf-box">
        <div className="vf-scroll" ref={box} tabIndex={0} aria-label={ja ? '館内図' : 'Floor map'}>
          <div className="vf-canvas" style={{ width: floor.w, height: floor.h }}>
            <svg width={floor.w} height={floor.h} viewBox={`0 0 ${floor.w} ${floor.h}`} aria-hidden="true">{Draw && <Draw ja={ja} level={level} />}</svg>
            {pins.filter((p) => p.level === level || p.level === 0).map((p) => (
              <button key={p.id} type="button" className="vf-pin" style={{ left: p.x, top: p.y }} aria-label={p.title} onClick={() => onPick(p.id)}>
                <span dangerouslySetInnerHTML={{ __html: p.html }} /><em>{p.label}</em>
              </button>
            ))}
          </div>
        </div>
        <span className="vf-hint">👆 {FT.pan[lang]}</span>
      </div>
      <p className="vf-note">{FT.num[lang]}</p>
      <a className="tc-link vf-src" href={floor.guide} target="_blank" rel="noopener noreferrer">{FT.official[lang]} ↗</a>
      <p className="vf-note small">{FT.own[lang]}{ja ? `出典：${FT.site.ja}・${mo}/${d} 確認` : ` ${FT.site[lang]} (${mo}/${d})`}</p>
    </>
  );
}
