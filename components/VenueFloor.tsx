'use client';
import { useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { FT, MK, MK_HALLS, type Floor } from '@/lib/venueFloor';
import type { Lang } from '@/lib/i18n';

/**
 * 館内図（イベナウが四角と丸だけで描いた図。公式の図の色・アイコン・細かい線は使わない）。
 * 建物の並び・向き・大きさの比は会場のフロアマップと同じ（公式と見比べて迷わないように・運営者の指摘 2026-12-26）。
 * 最初は全体を見せ、押した所・ボタンの所へ寄る。トイレを押すと、いつもの施設のシートが開く
 */
export type FloorPin = { id: number; x: number; y: number; level: number; title: string; html: string; label: string; side?: 'up' | 'left' | 'right' };
const INK = '#1b1530', SOFT = '#4b4560';

function T({ x, y, s = 11, c = INK, w = 700, a = 'middle', children }: { x: number; y: number; s?: number; c?: string; w?: number; a?: 'start' | 'middle' | 'end'; children: ReactNode }) {
  return <text x={x} y={y} fontSize={s} fontWeight={w} fill={c} textAnchor={a}>{children}</text>;
}

/** 国際会議場の部屋（階 → 番号と場所）。トイレの名前「201側」などの目印 */
const ROOMS: Record<number, [string, number, number, number, number][]> = {
  1: [['101', 449, 601, 483, 627], ['102', 483, 582, 504, 627], ['105', 518, 579, 566, 602], ['104', 518, 602, 566, 624], ['103', 518, 624, 566, 647]],
  2: [['201', 365, 546, 397, 600], ['202', 397, 526, 419, 546], ['203', 397, 505, 415, 526], ['204', 415, 505, 431, 526], ['205', 431, 505, 447, 526]],
  3: [['301', 386, 570, 420, 620], ['302', 457, 548, 483, 591], ['303', 457, 595, 483, 637], ['304', 386, 632, 422, 662]],
};
/** 座標は施設ガイドの上の場所（MK で画面の大きさに直す）。線は建物の外側と、つながる通路だけ */
function Makuhari({ ja, level }: { ja: boolean; level: number }) {
  const X = MK.x, Y = MK.y, one = level === 1, two = level === 2;
  const dim = (on: boolean) => (on ? INK : '#8a849b');
  const line = (on: boolean) => ({ stroke: INK, strokeWidth: 2, strokeOpacity: on ? 1 : 0.4, strokeLinejoin: 'round' as const });
  const pts = (v: [number, number][]) => v.map(([x, y]) => `${X(x)},${Y(y)}`).join(' ');
  const poly = (v: [number, number][], fill: string, on = true) => <polygon points={pts(v)} fill={fill} {...line(on)} />;
  const rect = (x0: number, y0: number, x1: number, y1: number): [number, number][] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const room = (on: boolean, c = '#fff') => (on ? c : '#efeadf'), walk = two ? '#fff3c4' : '#f7f2e3';
  const t = (x: number, y: number, a: string, b: string, o: { s?: number; c?: string; w?: number; a?: 'start' | 'middle' | 'end'; dy?: number } = {}) => (
    <T x={X(x)} y={Y(y) + (o.dy ?? 0)} s={o.s ?? 12} c={o.c ?? SOFT} w={o.w} a={o.a}>{ja ? a : b}</T>
  );
  const ev = level < 3;
  return (
    <>
      {/* 道路・広場 */}
      <polygon points={pts(rect(180, 721, 1452, 751))} fill="#dcd6c8" />
      {t(1330, 741, '道路', 'Road')}
      <polygon points={pts(rect(597, 518, 698, 655))} fill="#f3eee0" />{t(648, 585, '正面広場', 'Front square', { s: 11 })}
      <polygon points={pts(rect(1127, 548, 1224, 700))} fill="#f3eee0" />{t(1176, 583, '西広場', 'West Plaza', { s: 11 })}
      <polygon points={pts(rect(1232, 548, 1386, 700))} fill="#f3eee0" />{t(1309, 583, '屋外展示場', 'Outdoor space', { s: 11 })}
      {t(700, 700, 'タクシー', 'Taxi', { s: 11 })}{t(800, 700, 'バス', 'Bus', { s: 11 })}
      <rect x={X(713)} y={Y(775)} width={X(795) - X(713)} height={Y(1330) - Y(775)} rx={22} fill="#e6eddd" />
      {t(754, 1000, 'メッセ', 'Messe')}{t(754, 1000, 'モール', 'Mall', { dy: 14 })}
      {/* 歩行者デッキ（駅・ホテルへ） */}
      {poly([[160, 371], [298, 371], [298, 400], [320, 400], [320, 412], [286, 412], [286, 383], [160, 383]], walk, two)}
      {t(168, 362, '← ホテル方面', '← Hotels', { a: 'start', s: 11 })}
      {poly([[190, 674], [292, 674], [306, 688], [306, 786], [292, 800], [208, 800], [208, 1330], [173, 1330], [173, 786], [176, 688]], walk, two)}
      {poly(rect(173, 1315, 880, 1330), walk, two)}
      {poly(rect(208, 1036, 855, 1048), walk, two)}
      {t(230, 1302, '← 海浜幕張駅は この方向', '← To Kaihimmakuhari Sta.', { a: 'start', s: 13, w: 900 })}
      {/* 展示ホール1〜8 */}
      {MK_HALLS.map(([n, x]) => <g key={n}>{poly(rect(x, 195, x + 126, 400), room(one), one)}<T x={X(x + 63)} y={Y(318)} s={34} w={900} c={dim(one)}>{n}</T></g>)}
      {t(855, 186, '展示ホール1〜8（1階）', 'Halls 1–8 (1F)', { s: 13, w: 900, c: dim(one) })}{t(1062, 1309, '展示ホール9〜11（1階）', 'Halls 9–11 (1F)', { s: 13, w: 900, c: dim(one) })}
      {/* 中央モール（2階） */}
      {poly(rect(320, 400, 1390, 476), walk, two)}
      {t(1010, 443, '中央モール（2階）', 'Central Mall (2F)', { s: 14, w: 900, c: dim(two) })}
      {t(328, 443, '東エントランス', 'East Entrance', { a: 'start', s: 11.5, w: 900, c: dim(two) })}
      {t(1396, 443, '西', 'West', { a: 'start', s: 9.5, w: 900, c: dim(two) })}{t(1396, 443, 'エントランス', 'Entrance', { a: 'start', s: 9.5, w: 900, c: dim(two), dy: 13 })}
      {poly(rect(1390, 489, 1480, 500), walk, two)}
      {poly(rect(1480, 360, 1592, 520), '#e9ecf7')}
      {/* 中央エントランス・プラザと、ホール9〜11への連絡橋（2階） */}
      {poly([[727, 476], [853, 476], [853, 517], [858, 517], [858, 663], [845, 663], [845, 800], [881, 800], [881, 817], [832, 817], [832, 655], [727, 618]], walk, two)}
      {t(790, 560, '中央', 'Central', { s: 13, w: 900, c: dim(two) })}{t(790, 560, 'エントランス', 'Entrance', { s: 13, w: 900, c: dim(two), dy: 15 })}
      {t(826, 770, '連絡橋', 'Bridge', { s: 11, a: 'end', c: dim(two) })}
      {/* 幕張イベントホール（八角形に近い形） */}
      {poly([[978, 465], [1008, 465], [1008, 483], [1034, 483], [1092, 538], [1114, 538], [1114, 622], [1092, 622], [1034, 676], [935, 676], [886, 638], [886, 622], [858, 622], [858, 540], [886, 540], [935, 483], [978, 483]], room(ev), ev)}
{one && <>{poly([[918, 552], [1070, 552], [1088, 570], [1088, 606], [1070, 622], [918, 622], [902, 606], [902, 570]], '#f3eee0')}{t(995, 594, 'アリーナ', 'Arena', { s: 14, w: 900, c: INK })}</>}
      {t(985, 700, `イベントホール（${ev ? `${level}階` : '1・2階'}）`, `Event Hall (${ev ? `${level}F` : '1–2F'})`, { s: 13, w: 900, c: dim(ev) })}
      {/* 国際会議場 */}
      {two && poly(rect(447, 465, 464, 506), walk)}
      {poly([[397, 505], [591, 505], [591, 652], [515, 652], [515, 688], [332, 688], [332, 608], [364, 608], [364, 545], [397, 545]], '#fff')}
      {two && <>{poly(rect(500, 528, 580, 577), '#f3eee0')}{poly(rect(500, 577, 580, 626), '#f3eee0')}{t(540, 550, 'コンベンション', 'Convention', { s: 8 })}{t(540, 550, 'ホールA', 'Hall A', { s: 9.5, dy: 11 })}{t(540, 599, 'コンベンション', 'Convention', { s: 8 })}{t(540, 599, 'ホールB', 'Hall B', { s: 9.5, dy: 11 })}</>}
      {(ROOMS[level] ?? []).map(([n, x0, y0, x1, y1]) => <g key={n}><polygon points={pts(rect(x0, y0, x1, y1))} fill="#f3eee0" stroke={INK} strokeWidth={1.2} /><T x={(X(x0) + X(x1)) / 2} y={(Y(y0) + Y(y1)) / 2 + 3.5} s={x1 - x0 < 25 ? 6.8 : 9.5} c={SOFT}>{n}</T></g>)}
      {one && t(395, 678, 'ラウンジ', 'Lounge', { s: 9.5 })}
      {t(320, 520, `国際会議場（${level}階）`, `Conference (${level}F)`, { s: 13, w: 900, c: INK, a: 'middle', dy: 4 })}
      {/* 展示ホール9〜11 と エスプラナード（2階） */}
      {poly(rect(881, 817, 947, 1286), walk, two)}
      {t(914, 925, '2階', '2F', { s: 11, c: dim(two) })}{t(914, 925, '通路', 'walk', { s: 11, c: dim(two), dy: 13 })}
      {poly(rect(855, 1036, 881, 1048), walk, two)}{poly(rect(866, 1286, 880, 1330), walk, two)}
      {([[9, 817, 1052, 965], [10, 1052, 1168, 1092], [11, 1168, 1286, 1204]] as const).map(([n, y0, y1, ty]) => (
        <g key={n}>{poly(rect(947, y0, 1155, y1), room(one), one)}<T x={X(1062)} y={Y(ty) + 10} s={30} w={900} c={dim(one)}>{n}</T></g>
      ))}
    </>
  );
}

const DRAW: Record<string, (p: { ja: boolean; level: number }) => ReactNode> = { makuhari: Makuhari };
/** 行きたい所へ動かすボタン（x, y は図の上の真ん中・level を指定すると階も切り替える） */
const JUMPS: Record<string, { ja: string; en: string; x: number; y: number; level?: number }[]> = {
  makuhari: [
    { ja: 'ホール1〜4', en: 'Halls 1–4', x: 1130, y: 330, level: 1 }, { ja: 'ホール5〜8', en: 'Halls 5–8', x: 560, y: 330, level: 1 },
    { ja: 'ホール9〜11', en: 'Halls 9–11', x: 1070, y: 1050, level: 1 }, { ja: 'イベントホール', en: 'Event Hall', x: 985, y: 580 },
    { ja: '国際会議場', en: 'Conference', x: 470, y: 590 }, { ja: '駐車場', en: 'Parking', x: 1500, y: 430 },
  ].map((j) => ({ ...j, x: MK.x(j.x), y: MK.y(j.y) })),
};

export default function VenueFloor({ floor, pins, lang, onPick, onClose }: { floor: Floor; pins: FloorPin[]; lang: Lang; onPick: (id: number) => void; onClose: () => void }) {
  const Draw = DRAW[floor.key];
  const ja = lang === 'ja';
  const [, mo, d] = floor.checked.split('-').map(Number);
  const [level, setLevel] = useState(floor.levels[0]);
  const box = useRef<HTMLDivElement>(null);
  // 最初は全体（公式の図と見比べられるように）。押した所・ボタンの所へ寄る
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const [fit, setFit] = useState(0.32);
  useLayoutEffect(() => {
    const f = () => { if (box.current) setFit(Math.min(1, box.current.clientWidth / floor.w)); };
    f(); window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, [floor.w]);
  useLayoutEffect(() => {
    const el = box.current;
    if (el && at) el.scrollTo(at.x - el.clientWidth / 2, at.y - el.clientHeight / 2);
  }, [at]);
  const k = at ? 1 : fit;
  const zoomTo = (e: MouseEvent<HTMLDivElement>) => {
    if (at) return;
    e.stopPropagation(); e.preventDefault();
    const r = e.currentTarget.getBoundingClientRect();
    setAt({ x: (e.clientX - r.left) / fit, y: (e.clientY - r.top) / fit });
  };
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
        {(JUMPS[floor.key] ?? []).map((j) => <button key={j.ja} type="button" onClick={() => { if (j.level) setLevel(j.level); setAt({ x: j.x, y: j.y }); }}>{ja ? j.ja : j.en}</button>)}
      </div>
      <div className="vf-box">
        <div className="vf-scroll" ref={box} tabIndex={0} aria-label={ja ? '館内図' : 'Floor map'}>
          <div className={`vf-canvas${at ? '' : ' whole'}`} style={{ width: floor.w * k, height: floor.h * k }} onClickCapture={zoomTo}>
            <svg width={floor.w * k} height={floor.h * k} viewBox={`0 0 ${floor.w} ${floor.h}`} aria-hidden="true">{Draw && <Draw ja={ja} level={level} />}</svg>
            {pins.filter((p) => p.level === level || p.level === 0).map((p) => (
              <button key={p.id} type="button" className={`vf-pin ${p.side ?? ''}`} style={{ left: p.x * k, top: p.y * k }} aria-label={p.title} onClick={() => onPick(p.id)}>
                <span dangerouslySetInnerHTML={{ __html: p.html }} /><em>{p.label}</em>
              </button>
            ))}
          </div>
        </div>
        {at && <button type="button" className="vf-whole" onClick={() => setAt(null)}>⤢ {FT.whole[lang]}</button>}
        <span key={at ? 'p' : 'z'} className="vf-hint">👆 {at ? FT.pan[lang] : FT.zoom[lang]}</span>
      </div>
      <p className="vf-note">{FT.num[lang]}</p>
      <a className="tc-link vf-src" href={floor.guide} target="_blank" rel="noopener noreferrer">{FT.official[lang]} ↗</a>
      <p className="vf-note small">{FT.own[lang]}{ja ? `出典：${FT.site.ja}・${mo}/${d} 確認` : ` ${FT.site[lang]} (${mo}/${d})`}</p>
    </>
  );
}
