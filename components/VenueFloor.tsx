'use client';
import Ico from '@/components/Ico';
import { Ajinomoto, ARENA_JUMPS, Ariake, BigSight, Budokan, Escon, GlionArena, Hamasta, IgArena, SkyExpo, GardenTheater, Hanazono, KArena, KitaMesse, Kokugikan, Koshien, MarineMesse, OsakaJo, PayPayDome, PiaArena, PortMesse, SaitamaArena, TokyoDome, ToyotaArena, Vantelin, Yokoari } from './FloorArenas';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { floorFit, floorIcon, floorLabel, floorSex, FT, MK, MK_HALLS, type Floor, type FloorSex, type FloorToilet } from '@/lib/venueFloor';
import { IX, IX_62, IX_63, IX_C2 } from '@/lib/venueFloorIntex';
import { SD } from '@/lib/venueFloorSapporo';
import { NS } from '@/lib/venueFloorNissan';
import { KK, kk } from '@/lib/venueFloorKokuritsu';
import type { Lang } from '@/lib/i18n';
import { EXITS, spreadExits } from '@/lib/venueExits';
import { pickExit, useExitNow } from '@/lib/exitStore';
import { levelColor } from '@/lib/freshness';

/**
 * 館内図（イベナウが四角と丸だけで描いた図。公式の図の色・アイコン・細かい線は使わない）。
 * 建物の並び・向き・大きさの比は会場のフロアマップと同じ（公式と見比べて迷わないように・運営者の指摘 2026-12-26）。
 * 最初は全体を見せ、押した所・ボタンの所へ寄る。トイレを押すと、いつもの施設のシートが開く
 */
export type FloorPin = { id: number; x: number; y: number; level: number; title: string; html: string; label: string; side?: 'up' | 'left' | 'right'; sex?: FloorSex; /** 30分以内の投稿の混み具合（階のボタンの丸） */ lv?: number };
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

/** インテックス大阪：1〜6号館・センタービル・広場を四角だけで描く。2階・3階は1階の建物（うすい線）の上に重ねる */
function Intex({ ja, level }: { ja: boolean; level: number }) {
  type P = [number, number];
  const X = IX.x, Y = IX.y, one = level === 1;
  const box = (x0: number, y0: number, x1: number, y1: number): P[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const poly = (v: P[], fill: string, on = true) => <polygon points={v.map(([x, y]) => `${X(x)},${Y(y)}`).join(' ')} fill={fill} stroke={INK} strokeWidth={2} strokeOpacity={on ? 1 : 0.35} strokeLinejoin="round" />;
  const t = (x: number, y: number, a: string, b: string, o: { s?: number; c?: string; w?: number; a?: 'start' | 'middle' | 'end'; dy?: number } = {}) => (
    <T x={X(x)} y={Y(y) + (o.dy ?? 0)} s={o.s ?? 12} c={o.c ?? SOFT} w={o.w} a={o.a}>{ja ? a : b}</T>
  );
  const dim = one ? INK : '#8a849b', room = one ? '#fff' : '#efeadf', walk = one ? '#fff3c4' : '#f7f2e3';
  const hall = (n: string, r: [number, number, number, number], z = '') => (
    <g key={n + z}>{poly(box(...r), room, one)}
      <T x={X((r[0] + r[2]) / 2)} y={Y((r[1] + r[3]) / 2) + 6} s={z === 'B' && n === '5' ? 26 : 34} w={900} c={dim}>{n}{z && <tspan fontSize={16}>{z}</tspan>}</T></g>
  );
  /** 上の階の部屋（公式の図の場所 → 1階の建物の上） */
  const up = (f: (x: number, y: number) => P, r: [number, number, number, number], fill = '#fff') => poly([f(r[0], r[1]), f(r[2], r[1]), f(r[2], r[3]), f(r[0], r[3])], fill);
  const label = (f: (x: number, y: number) => P, x: number, y: number, a: string, b: string, s: number, dy = 0, w = 700, c = SOFT) => { const [px, py] = f(x, y); return t(px, py, a, b, { s, dy, w, c }); };
  return (
    <>
      {/* 広場・アーケード（1階の通路） */}
      {poly([[380, 772], [440, 745], [462, 730], [718, 730], [718, 588], [733, 588], [733, 742], [997, 742], [997, 782], [1267, 782], [1284, 802], [1284, 838], [1267, 857], [943, 857], [943, 793], [780, 793], [780, 1058], [713, 1058], [713, 900], [464, 900], [464, 1042], [443, 1042], [443, 885], [310, 885], [310, 866], [380, 866]], walk, one)}
      {poly(box(447, 755, 597, 868), one ? '#f7f2e3' : '#efeadf', false)}
      {t(522, 806, 'インテックス', 'INTEX', { c: dim })}{t(522, 806, 'プラザ', 'Plaza', { c: dim, dy: 15 })}
      {t(690, 818, 'スカイプラザ', 'Sky Plaza', { c: dim })}
      {t(880, 772, 'アーケード2', 'Arcade 2', { c: dim, s: 11 })}
      {t(372, 818, '西ゲート', 'West Gate', { a: 'end', w: 900, c: dim })}
      {one && <polygon points={`${X(384)},${Y(815)} ${X(376)},${Y(810)} ${X(376)},${Y(820)}`} fill={INK} />}
      {t(1244, 824, '東ゲート', 'East Gate', { w: 900, c: dim, s: 11 })}
      {/* センタービル・展示館 */}
      {poly(box(380, 575, 440, 772), room, one)}
      {one && <>{t(410, 690, 'センター', 'Center')}{t(410, 690, 'ビル', 'Bldg', { dy: 14 })}{t(410, 752, 'コンビニ', 'Store', { s: 10 })}</>}
      {hall('1', [250, 885, 443, 1042])}{hall('2', [464, 900, 713, 1058])}{hall('3', [780, 793, 935, 980])}{hall('4', [733, 588, 980, 742])}
      {hall('5', [462, 575, 520, 730], 'B')}{hall('5', [520, 575, 718, 730], 'A')}
      {level < 3 && <>{hall('6', [1033, 545, 1267, 782], 'B')}{hall('6', [1033, 857, 1267, 1090], 'A')}</>}
      {one && <>{poly(box(413, 885, 443, 906), '#fde8ef')}{t(436, 922, 'ベビールーム', 'Baby room', { a: 'end', s: 10.5 })}
        {t(859, 1032, '屋外展示場', 'Outdoor space', { s: 11 })}
        {t(1180, 824, '6号館1階', 'Hall 6 1F', { s: 11, w: 900, c: INK })}</>}
      {level === 2 && (
        <>
          {/* センタービル2階・5号館2階 */}
          {up(IX_C2, [67, 217, 190, 271])}{up(IX_C2, [112, 271, 190, 582], '#fff3c4')}{up(IX_C2, [67, 325, 112, 582])}{up(IX_C2, [140, 582, 190, 662])}
          {up(IX_C2, [190, 340, 303, 422], '#fff3c4')}{up(IX_C2, [270, 107, 311, 340], '#fff3c4')}{up(IX_C2, [270, 107, 454, 124], '#fff3c4')}{up(IX_C2, [270, 321, 434, 340], '#fff3c4')}
          {up(IX_C2, [311, 40, 430, 107])}{up(IX_C2, [311, 124, 430, 295])}{up(IX_C2, [430, 62, 454, 107])}{up(IX_C2, [430, 124, 454, 260])}
          {up(IX_C2, [303, 340, 346, 408])}{up(IX_C2, [346, 340, 434, 392])}
          {label(IX_C2, 362, 74, '会議室C〜E', 'Rooms C–E', 8, 3)}
          {label(IX_C2, 370, 205, '国際会議', 'Conference', 10, 0)}{label(IX_C2, 370, 205, 'ホール', 'Hall', 10, 13)}
          {label(IX_C2, 390, 366, '会議室A・B', 'Rooms A/B', 8, 3)}
          {label(IX_C2, 90, 450, '会議室', 'Rooms', 7.5, 3)}
          {t(376, 566, 'センタービル2階', 'Center Bldg 2F', { s: 12, w: 900, c: INK, a: 'start' })}
          {t(588, 600, '5号館2階', 'Hall 5 2F', { s: 13, w: 900, c: INK, a: 'start' })}
          {/* 6号館2階 */}
          {poly([IX_62(1378, 746), IX_62(1668, 746), IX_62(1690, 790), IX_62(1690, 846), IX_62(1668, 890), IX_62(1378, 890)], '#fff3c4')}
          {up(IX_62, [1516, 762, 1592, 874])}{up(IX_62, [1592, 762, 1644, 874])}
          {label(IX_62, 1554, 818, '会議室F', 'Room F', 11, 4)}{label(IX_62, 1447, 818, '6号館2階', 'Hall 6 2F', 13, 4, 900, INK)}
        </>
      )}
      {level === 3 && (
        <>
          {up(IX_63, [1748, 586, 1983, 783])}{up(IX_63, [1748, 855, 1983, 1048])}{up(IX_63, [1735, 786, 1890, 850], '#fff3c4')}
          {([['D', 684], ['C', 952]] as const).map(([z, y]) => { const [px, py] = IX_63(1866, y); return <T key={z} x={X(px)} y={Y(py) + 12} s={34} w={900}>6<tspan fontSize={16}>{z}</tspan></T>; })}
          {label(IX_63, 1812, 818, '6号館3階', 'Hall 6 3F', 13, 4, 900, INK)}
        </>
      )}
    </>
  );
}

/** 札幌ドーム：真上から見た丸と四角だけの図（向きは公式と同じ＝上が東）。階ごとに使う所だけ濃く描く */
function Sapporo({ ja, level }: { ja: boolean; level: number }) {
  const cx = SD.x, cy = SD.y, one = level === 1, two = level === 2, three = level === 3, b2 = level < 0;
  const ln = (on: boolean) => ({ stroke: INK, strokeWidth: 2, strokeOpacity: on ? 1 : 0.35, strokeLinejoin: 'round' as const });
  const poly = (v: [number, number][], fill: string, on = true) => <polygon points={v.map(([x, y]) => `${cx + x},${cy + y}`).join(' ')} fill={fill} {...ln(on)} />;
  const box = (x0: number, y0: number, x1: number, y1: number): [number, number][] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const t = (x: number, y: number, a: string, b: string, o: { s?: number; c?: string; w?: number; a?: 'start' | 'middle' | 'end' } = {}) => (
    <T x={cx + x} y={cy + y} s={o.s ?? 12} c={o.c ?? SOFT} w={o.w} a={o.a}>{ja ? a : b}</T>
  );
  const walk = '#fff3c4', pale = '#efeadf', dim = '#8a849b';
  const gate = (on: boolean) => ({ s: 13, w: 900, c: on ? INK : dim });
  return (
    <>
      {/* 北・南・西の建物（1階） */}
      {poly([[-250, -270], [-345, -235], [-465, 110], [-465, 240], [-330, 240], [-280, 60]], one ? walk : pale, one)}
      {one && <>{poly([[-345, -235], [-398, -235], [-470, -20], [-470, 110], [-465, 110]], '#fff')}{poly(box(-465, 180, -375, 240), '#fff')}</>}
      {poly([[290, -200], [420, -180], [455, 100], [300, 120]], one ? walk : pale, one)}
      {poly(box(-175, 320, 175, 440), one ? walk : pale, one)}{poly(box(-340, 440, 310, 525), one ? '#fff' : pale, one)}
      {one && <>{poly(box(-155, 372, -95, 440), '#fff')}{poly(box(95, 372, 155, 440), '#fff')}</>}
      {t(-15, 489, '西棟（会議室・トレーニングルーム）', 'West building', { c: one ? SOFT : dim })}
      {one && t(0, 428, '南北連絡通路', 'Corridor', { s: 10.5 })}
      {/* ドーム（東側は平ら）と客席 */}
      <path d={`M${cx - 150},${cy - 340} L${cx + 150},${cy - 340} A372,372 0 1 1 ${cx - 150},${cy - 340} Z`} fill={three ? '#f7f2e3' : one || two ? walk : pale} {...ln(true)} />
      {three && <path d={`M${cx - 150},${cy - 340} L${cx + 150},${cy - 340} L${cx + 190},${cy - 262} Q${cx},${cy - 218} ${cx - 190},${cy - 262} Z`} fill={walk} {...ln(true)} />}
      {!b2 && <circle cx={cx} cy={cy - 8} r={one ? 246 : 232} fill={one || two ? '#fff' : pale} {...ln(!three)} />}
      {b2 && poly(box(-85, -340, 85, -150), walk)}
      <ellipse cx={cx} cy={cy - 20} rx={b2 ? 180 : 158} ry={b2 ? 150 : 122} fill={b2 ? walk : '#e6eddd'} {...ln(b2)} />
      {t(0, -14, 'アリーナ', 'Arena', { s: 22, w: 900, c: b2 ? INK : SOFT })}{b2 && t(0, 10, '（地下2階）', '(B2F)')}
      {/* 通路の番号（1・2階の席をさがす目印） */}
      {(one || two) && ([['100', -96, -186], ['110', 72, -200], ['118・1', 158, -148], ['10', 205, -62], ['20', 206, 24], ['31', 164, 108], ['41', 72, 176], ['51', -72, 176], ['61', -160, 108], ['71', -204, 36], ['80', -207, -40], ['90', -182, -116]] as const).map(([n, x, y]) => <T key={n} x={cx + x} y={cy + y + 4} s={12} c={SOFT}>{n}</T>)}
      {(one || two) && <>{t(0, 142, '客席（数字は通路の番号）', 'Seats (aisle numbers)', { s: 11 })}</>}
      {/* 入口 */}
      {t(-463, -252, '北ゲート', 'North Gate', { ...gate(one), a: 'start' })}{one && <>{t(-336, -196, '3', '3', gate(true))}{t(-374, -78, '2', '2', gate(true))}{t(-430, 90, '1', '1', gate(true))}{t(-463, 262, '← 福住駅', '← Fukuzumi Sta.', { a: 'start' })}</>}
      {t(470, -198, '南ゲート', 'South Gate', { ...gate(one), a: 'end' })}{one && <>{t(400, -140, '3', '3', gate(true))}{t(418, -40, '2', '2', gate(true))}{t(434, 70, '1', '1', gate(true))}{t(470, 142, 'バス・駐車場 →', 'Bus / parking →', { a: 'end' })}</>}
      {one && <>{t(0, 392, '西ゲート', 'West Gate', gate(true))}</>}
      {two && <>{t(0, -352, '東ゲート', 'East Gate', gate(true))}{t(0, 346, '2階テラス側', 'Terrace side', { s: 12 })}</>}
      {three && <>{t(0, -306, 'ファミリーシート', 'Family seats', { s: 12, w: 900, c: INK })}{t(0, -258, 'キッズパーク', "Kids' park", { s: 11 })}</>}
      {b2 && <>{t(0, -300, 'インターセクション', 'Intersection', { s: 12 })}</>}
    </>
  );
}

/** 日産スタジアム：外形・客席・ピッチだけの簡単な図（向きは公式と同じ＝上が東ゲート） */
function Nissan({ ja, level }: { ja: boolean; level: number }) {
  const { x: cx, y: cy, k } = NS;
  const p = (x: number, y: number) => `${cx + x * k},${cy + y * k}`;
  /** 上下が平らで左右がふくらんだ形（a＝平らな所の半分・b＝上下・c＝左右の端・d＝角のふくらみ） */
  const oval = (a: number, b: number, c: number, d: number) => `M${p(-a, -b)} L${p(a, -b)} Q${p(c, -d)} ${p(c, 0)} Q${p(c, d)} ${p(a, b)} L${p(-a, b)} Q${p(-c, d)} ${p(-c, 0)} Q${p(-c, -d)} ${p(-a, -b)} Z`;
  const t = (x: number, y: number, a: string, b: string, o: { s?: number; c?: string; w?: number; a?: 'start' | 'middle' | 'end' } = {}) => <T x={cx + x * k} y={cy + y * k + 5} s={o.s ?? 13} c={o.c ?? SOFT} w={o.w} a={o.a}>{ja ? a : b}</T>;
  const g = { s: 15, w: 900, c: INK };
  const six = level === 6;
  return (
    <>
      <path d={six ? oval(150, 196, 250, 165) : oval(150, 205, 264, 172)} fill="#fff3c4" stroke={INK} strokeWidth={2} />
      <path d={oval(128, 146, 180, 122)} fill="#fff" stroke={INK} strokeWidth={2} />
      <path d={oval(112, 106, 150, 88)} fill="#e6eddd" stroke={INK} strokeWidth={2} strokeOpacity={0.35} />
      <rect x={cx - 84 * k} y={cy - 54 * k} width={168 * k} height={108 * k} fill="none" stroke={INK} strokeOpacity={0.3} strokeWidth={2} />
      <line x1={cx} x2={cx} y1={cy - 54 * k} y2={cy + 54 * k} stroke={INK} strokeOpacity={0.3} strokeWidth={2} />
      {t(0, 0, 'ピッチ', 'Pitch', { s: 24, w: 900 })}
      {t(0, -94, 'バックスタンド', 'Back stand')}{t(0, 94, 'メインスタンド', 'Main stand')}{t(-117, 0, '北サイド', 'North')}{t(117, 0, '南サイド', 'South')}
      {/* 座席のブロック（1階席・4階と5階から入る） */}
      {!six && ([['E16', -112, -126], ['E15', -68, -126], ['E14', -22, -126], ['E13', 22, -126], ['E12', 68, -126], ['E11', 112, -126], ['W11', -112, 126], ['W12', -68, 126], ['W13', -22, 126], ['W14', 22, 126], ['W15', 68, 126], ['W16', 112, 126],
        ['N11', -146, -92], ['N12', -158, -56], ['N13', -164, -20], ['N14', -164, 20], ['N15', -158, 56], ['N16', -146, 92], ['S16', 146, -92], ['S15', 158, -56], ['S14', 164, -20], ['S13', 164, 20], ['S12', 158, 56], ['S11', 146, 92]] as const).map(([n, x, y]) => <T key={n} x={cx + x * k} y={cy + y * k + 5} s={12} c={SOFT}>{n}</T>)}
      {six && <>{t(0, -126, '2階席へは7階から（7階にトイレはありません）', 'Upper seats: enter from 7F (no toilets on 7F)', { s: 12 })}</>}
      {level === 4 ? <>{t(0, -216, '東ゲート', 'East Gate', g)}{t(0, 216, '西ゲート', 'West Gate', g)}{t(-225, 0, '北ゲート', 'North Gate', g)}{t(225, 0, '南ゲート', 'South Gate', g)}</>
        : <>{t(0, -216, '東ゲート側', 'East Gate side', { c: '#8a849b' })}{t(0, 216, '西ゲート側', 'West Gate side', { c: '#8a849b' })}</>}
    </>
  );
}

/** 国立競技場：だ円に近い形だけの簡単な図（向きは公式と同じ＝上が青山門） */
function Kokuritsu({ ja, level }: { ja: boolean; level: number }) {
  /** 四角に少し近いだ円（rx, ry は公式の図の大きさ） */
  const ring = (rx: number, ry: number, n = 2.4) => Array.from({ length: 73 }, (_, i) => {
    const a = (i / 72) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    return `${(KK.x + Math.sign(c) * Math.abs(c) ** (2 / n) * rx * KK.k).toFixed(1)},${(KK.y + Math.sign(s) * Math.abs(s) ** (2 / n) * ry * KK.k).toFixed(1)}`;
  }).join(' ');
  const t = (px: number, py: number, a: string, b: string, o: { s?: number; c?: string; w?: number; a?: 'start' | 'middle' | 'end' } = {}) => { const [x, y] = kk(px, py); return <T key={a + px} x={x} y={y + 4} s={o.s ?? 12} c={o.c ?? SOFT} w={o.w} a={o.a}>{ja ? a : b}</T>; };
  const box = (x0: number, y0: number, x1: number, y1: number, on = true) => { const [x, y] = kk(x0, y0); return <rect x={x} y={y} width={(x1 - x0) * KK.k} height={(y1 - y0) * KK.k} fill={on ? '#fff3c4' : '#efeadf'} stroke={INK} strokeWidth={2} strokeOpacity={on ? 1 : 0.35} />; };
  const one = level === 1, two = level === 2, g = { s: 15, w: 900, c: INK }, bb = { s: 10.5, c: '#8a6d00' };
  const seats = one ? [['131', 763, 318], ['128', 908, 324], ['126', 1008, 348], ['124', 1080, 392], ['122', 1128, 450], ['120', 1158, 554], ['117', 1128, 734], ['115', 1080, 794], ['113', 1008, 836], ['111', 908, 862], ['108', 763, 866], ['105', 618, 862], ['103', 516, 836], ['101', 440, 794], ['145', 396, 734], ['142', 362, 562], ['140', 396, 450], ['138', 440, 392], ['136', 516, 348], ['134', 618, 324]]
    : two ? [['237', 763, 288], ['234', 908, 296], ['231', 1040, 336], ['228', 1118, 392], ['225', 1180, 486], ['222', 1200, 614], ['219', 1164, 742], ['216', 1098, 820], ['213', 1002, 868], ['210', 908, 892], ['206', 763, 900], ['202', 616, 892], ['261', 526, 868], ['258', 428, 820], ['255', 362, 742], ['252', 328, 614], ['249', 346, 486], ['246', 402, 392], ['243', 486, 336], ['240', 616, 296]]
      : [['338', 763, 262], ['335', 912, 268], ['331', 1080, 332], ['328', 1160, 400], ['325', 1216, 524], ['322', 1216, 660], ['319', 1160, 784], ['316', 1080, 852], ['312', 912, 916], ['309', 763, 922], ['306', 612, 916], ['302', 446, 852], ['357', 366, 784], ['354', 310, 660], ['351', 310, 524], ['348', 366, 400], ['345', 446, 332], ['341', 612, 268]];
  return (
    <>
      {!one && !two ? null : <>{box(140, 445, 262, 738)}{box(1264, 445, 1386, 738)}{box(662, 112, 864, 200)}</>}
      <polygon points={one ? ring(526, 414) : two ? ring(526, 420) : ring(562, 446)} fill="#fff3c4" stroke={INK} strokeWidth={2} />
      <polygon points={one ? ring(426, 304) : two ? ring(458, 334) : ring(478, 356)} fill="#fff" stroke={INK} strokeWidth={2} />
      <polygon points={ring(346, 226)} fill="#e6eddd" stroke={INK} strokeWidth={2} strokeOpacity={0.35} />
      <rect x={KK.x - 186 * KK.k} y={KK.y - 121 * KK.k} width={372 * KK.k} height={242 * KK.k} fill="none" stroke={INK} strokeOpacity={0.3} strokeWidth={2} />
      {t(763, 588, 'ピッチ', 'Pitch', { s: 24, w: 900 })}
      {t(763, 398, 'バックスタンド', 'Back stand')}{t(763, 786, 'メインスタンド', 'Main stand')}{t(490, 588, '北サイド', 'North')}{t(1036, 588, '南サイド', 'South')}
      {(seats as [string, number, number][]).map(([n, x, y]) => t(x, y, n, n, { s: 11.5 }))}
      {/* 入口（公式の名前） */}
      {one && <>
        {t(198, 575, 'A', 'A', { s: 20, w: 900, c: INK })}{t(198, 606, '千駄ケ谷門', 'Sendagaya', { s: 10.5 })}{t(1328, 575, 'E', 'E', { s: 20, w: 900, c: INK })}{t(1328, 606, '外苑門', 'Gaien', { s: 10.5 })}
        {t(763, 92, 'G 青山門', 'G Aoyama Gate', g)}{t(763, 1030, 'C 中央門', 'C Central Gate', g)}{t(334, 268, 'H', 'H', g)}{t(1190, 268, 'F', 'F', g)}{t(334, 920, 'B', 'B', g)}{t(1190, 920, 'D', 'D', g)}
        {t(420, 336, 'H1・H2', 'H1–H2', { s: 11, w: 900, c: INK })}{t(1106, 336, 'F1・F2', 'F1–F2', { s: 11, w: 900, c: INK })}{t(420, 850, 'B1・B2', 'B1–B2', { s: 11, w: 900, c: INK })}{t(1106, 850, 'D1・D2', 'D1–D2', { s: 11, w: 900, c: INK })}
      </>}
      {two && <>{t(198, 590, 'A1', 'A1', g)}{t(1328, 590, 'E1', 'E1', g)}{t(763, 140, 'G1 青山門', 'G1 Aoyama', g)}</>}
      {level === 4 && <>{t(284, 382, 'A2', 'A2', g)}{t(284, 806, 'A6', 'A6', g)}{t(1242, 382, 'E6', 'E6', g)}{t(1242, 806, 'E2', 'E2', g)}</>}
      {/* ベビーケアルーム（公式の図の場所。使えるかは催しごとにちがう） */}
      {(one ? [[1098, 276], [300, 474], [1202, 808], [540, 882]] : two ? [[336, 388], [1190, 388]] : [[296, 440], [1226, 756]]).map(([x, y]) => t(x, y, 'ベビーケア', 'Baby care', bb))}
    </>
  );
}

const DRAW: Record<string, (p: { ja: boolean; level: number }) => ReactNode> = { makuhari: Makuhari, intex: Intex, sapporo: Sapporo, nissan: Nissan, kokuritsu: Kokuritsu, vantelin: Vantelin, yokoari: Yokoari, karena: KArena, osakajo: OsakaJo, escon: Escon, ajinomoto: Ajinomoto, bigsight: BigSight, ariake: Ariake, portmesse: PortMesse, marinemesse: MarineMesse, kitamesse: KitaMesse, koshien: Koshien, hamasta: Hamasta, ssa: SaitamaArena, budokan: Budokan, toyota: ToyotaArena, paypay: PayPayDome, tdome: TokyoDome, pia: PiaArena, glion: GlionArena, igarena: IgArena, kokugikan: Kokugikan, skyexpo: SkyExpo, gardent: GardenTheater, hanazono: Hanazono };
/** 行きたい所へ寄るボタン（at＝図の上の範囲 x0, y0, x1, y1・level を指定すると階も切り替える） */
const JUMPS: Record<string, { ja: string; en: string; at: [number, number, number, number]; level?: number }[]> = {
  ...ARENA_JUMPS,
  makuhari: ([
    { ja: 'ホール1〜4', en: 'Halls 1–4', at: [849, 172, 1390, 476], level: 1 }, { ja: 'ホール5〜8', en: 'Halls 5–8', at: [320, 172, 849, 476], level: 1 },
    { ja: 'ホール9〜11', en: 'Halls 9–11', at: [870, 810, 1225, 1318], level: 1 }, { ja: 'イベントホール', en: 'Event Hall', at: [850, 460, 1122, 712] },
    { ja: '国際会議場', en: 'Conference', at: [235, 465, 610, 760] }, { ja: '駐車場', en: 'Parking', at: [1390, 350, 1592, 530] },
  ] as { ja: string; en: string; at: [number, number, number, number]; level?: number }[]).map((j) => ({ ...j, at: [MK.x(j.at[0]), MK.y(j.at[1]), MK.x(j.at[2]), MK.y(j.at[3])] })),
  intex: ([
    { ja: '1・2号館', en: 'Halls 1–2', at: [245, 840, 720, 1062], level: 1 }, { ja: '3・4号館', en: 'Halls 3–4', at: [700, 582, 990, 985], level: 1 },
    { ja: '5号館', en: 'Hall 5', at: [370, 570, 725, 775], level: 1 }, { ja: '6号館A・B', en: 'Hall 6 A/B', at: [940, 540, 1290, 1095], level: 1 },
    { ja: '6号館C・D', en: 'Hall 6 C/D', at: [1015, 540, 1290, 1095], level: 3 }, { ja: '2階 会議場', en: '2F rooms', at: [360, 480, 670, 775], level: 2 },
  ] as { ja: string; en: string; at: [number, number, number, number]; level?: number }[]).map((j) => ({ ...j, at: [IX.x(j.at[0]), IX.y(j.at[1]), IX.x(j.at[2]), IX.y(j.at[3])] })),
  kokuritsu: [
    { ja: '北（A）', en: 'North (A)', at: [20, 110, 400, 690] }, { ja: '南（E）', en: 'South (E)', at: [570, 110, 950, 690] },
    { ja: '東（G）', en: 'East (G)', at: [215, 20, 755, 330] }, { ja: '西（C）', en: 'West (C)', at: [215, 470, 755, 750] },
  ],
  nissan: [
    { ja: '東側', en: 'East', at: [175, 15, 755, 330] }, { ja: '西側', en: 'West', at: [175, 415, 755, 750] },
    { ja: '北側', en: 'North', at: [25, 100, 420, 645] }, { ja: '南側', en: 'South', at: [510, 100, 905, 645] },
  ],
  sapporo: [
    { ja: '北ゲート側', en: 'North side', at: [5, 120, 330, 660], level: 1 }, { ja: '西ゲート側', en: 'West side', at: [215, 520, 755, 860], level: 1 },
    { ja: '南ゲート側', en: 'South side', at: [640, 120, 965, 660], level: 1 },
  ],
};
/** これより小さいときは「全体」：名前を出さない */
const NAME_K = 0.66;
const MAX_K = 2.4;

/**
 * 図を指で動かす（1本指で移動・2本指で拡大縮小・2回続けて押すと拡大。パソコンはドラッグとホイール）。
 * 枠の中のスクロールは使わない：うしろの画面のスクロールとぶつかって、とても動かしにくかったため（運営者の指摘 2026-12-26）
 */
export function usePanZoom(w: number, h: number, onWhole: (v: boolean) => void, onPick: (id: number) => void, /** 余白を切って大きく見せる範囲（公演中のトイレ） */ crop?: RefObject<[number, number, number, number] | null>) {
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLDivElement>(null);
  const v = useRef({ k: 0.3, x: 0, y: 0 }), raf = useRef(0), moved = useRef(false), fitted = useRef(true);
  const cb = useRef(onWhole); cb.current = onWhole;
  const pick = useRef(onPick); pick.current = onPick;
  const fitK = () => { const b = box.current; const r = crop?.current; return b ? r ? Math.min(MAX_K, b.clientWidth / (r[2] - r[0]), b.clientHeight / (r[3] - r[1])) : Math.min(b.clientWidth / w, b.clientHeight / h) : 0.3; };
  const put = (k: number, x: number, y: number) => {
    const b = box.current, c = canvas.current;
    if (!b || !c) return;
    k = Math.min(MAX_K, Math.max(fitK(), k));
    // 図が枠の外へ行ってしまわないように（枠より小さいときは真ん中）
    const lim = (p: number, size: number, frame: number) => (size <= frame ? (frame - size) / 2 : Math.min(36, Math.max(frame - size - 36, p)));
    if (crop?.current && k <= fitK() * 1.001) { const r = crop.current; x = b.clientWidth / 2 - ((r[0] + r[2]) / 2) * k; y = b.clientHeight / 2 - ((r[1] + r[3]) / 2) * k; }
    else { x = lim(x, w * k, b.clientWidth); y = lim(y, h * k, b.clientHeight); }
    v.current = { k, x, y };
    c.style.transform = `translate(${x}px, ${y}px)`;
    c.style.setProperty('--k', String(k)); c.style.setProperty('--p', String(Math.min(1.35, Math.max(0.42, k))));
    c.classList.toggle('whole', k < NAME_K);
    fitted.current = k <= fitK() * 1.02;
    cb.current(fitted.current);
  };
  const stop = () => cancelAnimationFrame(raf.current);
  /** 図の上の場所 (cx, cy) が枠の真ん中に来るように、なめらかに動かす */
  const go = (k: number, cx: number, cy: number, ms = 320) => {
    const b = box.current; if (!b) return;
    stop();
    k = Math.min(MAX_K, Math.max(fitK(), k));
    const f = { ...v.current }, bw = b.clientWidth / 2, bh = b.clientHeight / 2;
    const fx = (bw - f.x) / f.k, fy = (bh - f.y) / f.k, t0 = performance.now();
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) ms = 0;
    const step = () => {
      const t = ms ? Math.min(1, (performance.now() - t0) / ms) : 1, e = 1 - Math.pow(1 - t, 3);
      const kk = f.k * Math.pow(k / f.k, e), x = fx + (cx - fx) * e, y = fy + (cy - fy) * e;
      put(kk, bw - x * kk, bh - y * kk);
      if (t < 1) raf.current = requestAnimationFrame(step);
    };
    step();
  };
  const whole = () => { const r = crop?.current; go(fitK(), r ? (r[0] + r[2]) / 2 : w / 2, r ? (r[1] + r[3]) / 2 : h / 2); };
  /** 範囲が変わった（階を切り替えた）とき、全体を見ていれば合わせ直す */
  const refit = () => { if (fitted.current) { stop(); put(0, 0, 0); } };
  const region = (r: [number, number, number, number]) => {
    const b = box.current; if (!b) return;
    go(Math.min(1.5, Math.max(NAME_K + 0.04, Math.min((b.clientWidth - 16) / (r[2] - r[0]), (b.clientHeight - 16) / (r[3] - r[1])))), (r[0] + r[2]) / 2, (r[1] + r[3]) / 2);
  };
  useLayoutEffect(() => {
    const b = box.current; if (!b) return;
    put(0, 0, 0);
    const ro = new ResizeObserver(() => (fitted.current ? put(0, 0, 0) : put(v.current.k, v.current.x, v.current.y)));
    ro.observe(b);
    const pts = new Map<number, { x: number; y: number }>();
    let tapAt: { x: number; y: number } | null = null;
    let start = { x: 0, y: 0 }, vel = { x: 0, y: 0, t: 0 }, lastTap = { t: 0, x: 0, y: 0 };
    const at = (e: { clientX: number; clientY: number }) => { const r = b.getBoundingClientRect(); return { x: e.clientX - r.left - b.clientLeft, y: e.clientY - r.top - b.clientTop }; };
    const zoomAt = (p: { x: number; y: number }, k: number) => { const c = v.current; k = Math.min(MAX_K, Math.max(fitK(), k)); put(k, p.x - ((p.x - c.x) / c.k) * k, p.y - ((p.y - c.y) / c.k) * k); };
    const down = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      stop(); tapAt = null;
      if (!pts.size) { moved.current = false; start = at(e); }
      else moved.current = true; // 2本目の指
      pts.set(e.pointerId, at(e)); vel = { x: 0, y: 0, t: performance.now() };
    };
    const move = (e: PointerEvent) => {
      const was = pts.get(e.pointerId); if (!was) return;
      const now = at(e);
      if (pts.size === 1) {
        if (!moved.current) { if (Math.hypot(now.x - start.x, now.y - start.y) < 7) return; moved.current = true; }
        const c = v.current, dx = now.x - was.x, dy = now.y - was.y, t = performance.now(), dt = Math.max(1, t - vel.t);
        vel = { x: vel.x * 0.6 + (dx / dt) * 0.4, y: vel.y * 0.6 + (dy / dt) * 0.4, t };
        put(c.k, c.x + dx, c.y + dy);
      } else {
        const other = [...pts].find(([id]) => id !== e.pointerId)![1];
        const d0 = Math.hypot(was.x - other.x, was.y - other.y), d1 = Math.hypot(now.x - other.x, now.y - other.y);
        const c = v.current; put(c.k, c.x + (now.x - was.x) / 2, c.y + (now.y - was.y) / 2);
        if (d0 > 10) zoomAt({ x: (now.x + other.x) / 2, y: (now.y + other.y) / 2 }, v.current.k * (d1 / d0));
      }
      pts.set(e.pointerId, now);
    };
    const up = (e: PointerEvent) => {
      if (!pts.delete(e.pointerId) || pts.size) return;
      if (e.type === 'pointercancel') return;
      if (moved.current) { // 指を離したあと、少しすべらせる
        if (performance.now() - vel.t > 60 || Math.hypot(vel.x, vel.y) < 0.15) return;
        let last = performance.now();
        const glide = () => {
          const t = performance.now(), dt = Math.min(40, t - last); last = t;
          const c = v.current; put(c.k, c.x + vel.x * dt, c.y + vel.y * dt);
          const f = Math.pow(0.995, dt); vel.x *= f; vel.y *= f;
          if (Math.hypot(vel.x, vel.y) > 0.03) raf.current = requestAnimationFrame(glide);
        };
        raf.current = requestAnimationFrame(glide);
        return;
      }
      tapAt = { x: e.clientX, y: e.clientY };
    };
    /**
     * 押した所から、いちばん近いトイレを自分で決めて開く（印か、その名前の上）。
     * ブラウザの「押したボタン」は使わない：印は大きさ0のボタンなので、iPhone では離れた別のトイレが選ばれることがあった（2026-12-26 修正）
     */
    const tap = (q: { x: number; y: number }) => {
      const p = at({ clientX: q.x, clientY: q.y }), c = v.current, t = performance.now(), small = c.k < NAME_K, roomy = !!crop?.current;
      const x = (p.x - c.x) / c.k, y = (p.y - c.y) / c.k;
      let best = 0, near = roomy ? 26 : small ? 20 : 30;
      for (const el of b.querySelectorAll<HTMLElement>('.vf-pin')) {
        const r = el.getBoundingClientRect(), n = el.classList.contains('vx') ? el.firstElementChild?.getBoundingClientRect() : roomy && el.querySelector('.mk-badge') ? el.querySelector('.mk-badge')!.getBoundingClientRect() : small ? null : el.querySelector(':scope > em')?.getBoundingClientRect();
        const onName = n && q.x >= n.left - 2 && q.x <= n.right + 2 && q.y >= n.top - 2 && q.y <= n.bottom + 2;
        const far = onName ? 0 : Math.hypot(r.x - q.x, r.y - q.y);
        if (far < near) { near = far; best = Number(el.dataset.id); }
      }
      if (best) { lastTap.t = 0; pick.current(best); return; }
      if (small) { go(1, x, y); lastTap.t = 0; return; } // 全体のときに何も無い所を押したら、そこへ寄る
      if (t - lastTap.t < 320 && Math.hypot(p.x - lastTap.x, p.y - lastTap.y) < 30) { go(c.k * 1.6, x, y); lastTap.t = 0; return; }
      lastTap = { t, ...p };
    };
    // 指：離したときにここで決める（あとから来る click は止める＝開いたばかりの画面のボタンを押してしまわないように）
    const lift = (e: TouchEvent) => { if (e.cancelable) e.preventDefault(); const q = tapAt; if (e.touches.length || !q) return; tapAt = null; tap(q); };
    // マウス：click で決める。キーボード（detail 0）はボタンのまま
    const click = (e: MouseEvent) => { if (e.detail === 0) return; e.stopPropagation(); e.preventDefault(); const q = tapAt; tapAt = null; if (q) tap(q); };
    const wheel = (e: WheelEvent) => { e.preventDefault(); stop(); zoomAt(at(e), v.current.k * Math.exp(-e.deltaY * 0.0018)); };
    const hold = (e: TouchEvent) => { if (e.cancelable) e.preventDefault(); };
    const still = () => { b.scrollLeft = 0; b.scrollTop = 0; };
    b.addEventListener('pointerdown', down); window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    b.addEventListener('click', click, true); b.addEventListener('wheel', wheel, { passive: false }); b.addEventListener('touchmove', hold, { passive: false }); b.addEventListener('scroll', still); b.addEventListener('touchend', lift, { passive: false });
    return () => {
      stop(); ro.disconnect();
      b.removeEventListener('pointerdown', down); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      b.removeEventListener('click', click, true); b.removeEventListener('wheel', wheel); b.removeEventListener('touchmove', hold); b.removeEventListener('scroll', still); b.removeEventListener('touchend', lift);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w, h]);
  return { box, canvas, whole, region, refit };
}

/** 施設の画面の上に出す小さな館内図：押したトイレのまわりと、その場所（まちがえて別のトイレを開いていないか一目で分かるように） */
export function FloorMini({ floor, toilet, lang }: { floor: Floor; toilet: Pick<FloorToilet, 'floor' | 'x' | 'y' | 'name' | 'en'>; lang: Lang }) {
  const Draw = DRAW[floor.key], ja = lang === 'ja', W = 330, H = 176;
  const x = Math.min(floor.w - W, Math.max(0, toilet.x - W / 2)), y = Math.min(floor.h - H, Math.max(0, toilet.y - H / 2));
  return (
    <div className="vf-mini">
      <svg viewBox={`${x} ${y} ${W} ${H}`} role="img" aria-label={ja ? toilet.name : toilet.en}>
        {Draw && <Draw ja={ja} level={toilet.floor || 1} />}
        <circle cx={toilet.x} cy={toilet.y} r={21} fill="#e0245e" fillOpacity={0.22} />
        <circle cx={toilet.x} cy={toilet.y} r={11} fill="#e0245e" stroke="#fff" strokeWidth={3} />
      </svg>
      <span>{toilet.floor ? floorLabel(toilet.floor, ja) : ja ? '屋外' : 'Outdoor'}・{ja ? 'ここ' : 'here'} 🔴</span>
    </div>
  );
}

/** 名前から階・「（屋外）」を外す（階の札を別に出すため） */
export const floorTitle = (name: string) => name.replace(/([ぁ-んァ-ヶ一-龠ー])[1-7]階 ?/, '$1 ').replace(/^(?:地下)?[1-7]階 /, '').replace(/^B?[1-7]F, (.)/, (_, c) => c.toUpperCase()).replace(/（屋外）| ?\(outdoor\)/, '').replace(/ [1-3]F\b/, '').replace(/ の/, 'の').trim();
/** 女性用・男性用・多目的の印と文字（一覧・施設の画面・図の下の見方） */
export const SexMark = ({ sex, lang }: { sex: FloorSex; lang: Lang }) => <span className={`fl-sex s-${sex}`}><i aria-hidden dangerouslySetInnerHTML={{ __html: floorIcon(sex, 13) }} />{FT[sex === 'f' ? 'women' : sex === 'm' ? 'men' : 'multi'][lang]}</span>;
export const FloorBadge = ({ toilet, lang }: { toilet: FloorToilet; lang: Lang }) => <><span className={`fl-badge ${toilet.floor ? '' : 'out'}`}>{toilet.floor ? floorLabel(toilet.floor, lang === 'ja') : lang === 'ja' ? '屋外' : 'Outdoor'}</span>{floorSex(toilet) && <SexMark sex={floorSex(toilet)} lang={lang} />}</>;
/** 設備（会場の公式の案内にあるものだけ）。list＝一覧の行では絵だけ */
export function FloorFacts({ toilet: x, lang, list = false }: { toilet: FloorToilet; lang: Lang; list?: boolean }) {
  const items = [x.wc && { i: '♿', t: FT.wc[lang], s: x.wcSide === 'f' ? FT.babyW[lang] : x.wcSide === 'm' ? FT.menIn[lang] : '' }, x.os && { i: '✚', t: FT.os[lang] }, x.baby && { i: '🍼', t: FT.baby[lang], s: x.babyW ? FT.babyW[lang] : '' }].filter(Boolean) as { i: string; t: string; s?: string }[];
  if (list) return <span className="fl-line"><FloorBadge toilet={x} lang={lang} />{items.filter((it) => it.i !== '✚').map((it) => <span key={it.i} role="img" aria-label={it.t}>{it.i}</span>)}</span>;
  return (
    <>
      {items.length > 0 && <ul className="fl-facts">{items.map((it) => <li key={it.i}><span aria-hidden>{it.i}</span><b>{it.t}</b>{it.s && <small>{it.s}</small>}</li>)}</ul>}
      {!!(x.f || x.m) && <p className="fl-rooms">{FT.rooms[lang]}<b>{FT.women[lang]} {x.f}</b><b>{FT.men[lang]} {x.m}</b></p>}
      {x.limited && <p className="fl-rooms">⚠️ {FT.limited[lang]}</p>}
    </>
  );
}

/** 「女性用のトイレ ○か所」（下の一覧の先頭。♿ のときは図の上にも） */
export const FloorOnly = ({ kind, n, lang, free, onClear }: { kind: FloorSex; n: number; lang: Lang; /** 空いている順に並べたとき */ free?: boolean; /** 管理画面の見くらべだけ */ onClear?: () => void }) => (
  <p className="vf-only on"><span>{FT[kind === 'f' ? 'onlyF' : kind === 'm' ? 'onlyM' : 'onlyU'][lang].replace('{n}', String(n))}</span>{free && <small>{FT.free[lang]}</small>}{onClear && <button type="button" onClick={onClear}>{FT.clear[lang]}</button>}</p>
);

export default function VenueFloor({ floor, pins: every, lang, kind: given, onKind, onPick, onClose, onBig, onLevel, ask = false, share: say, noTitle = false, exitOnly = false, ahead = false, main, children }: { /** 公演中のトイレ（v31.5）：図を大きく・札を大きく・階のボタンに色の丸。sel＝いま選んでいるトイレ */ main?: { sel: number | null }; /** 図のすぐ下に出すもの */ children?: ReactNode; /** 帰りの時間帯の前の下見（場所だけ・投稿はまだ） */ ahead?: boolean; /** 出口だけの図（帰りの混雑のカードから） */ exitOnly?: boolean; /** 図の上の呼びかけ（黄色い帯・2行）。main＝1行目・sub＝2行目 */ share?: { main: string; sub: string }; /** 上に同じ題の行があるとき */ noTitle?: boolean; /** まだ女性用・男性用を選んでいない端末：タブの上で1行聞く（画面をふさがない） */ ask?: boolean; /** 絞り込み（ページの一覧とそろえるとき） */ kind?: FloorSex; onKind?: (k: FloorSex) => void; floor: Floor; pins: FloorPin[]; lang: Lang; onPick: (id: number) => void; /** 下から出る画面のとき */ onClose?: () => void; /** ページの中に出すとき（「大きく」を押した） */ onBig?: () => void; /** 管理画面の見くらべ：階が変わったら知らせる（題・注意書きは出さない） */ onLevel?: (n: number) => void }) {
  const Draw = DRAW[floor.key];
  const ja = lang === 'ja';
  const [, mo, d] = floor.checked.split('-').map(Number);
  const [level, setLevel] = useState(() => (floor.first ? [floor.first, ...floor.levels] : floor.levels).find((n) => !given || every.some((p) => p.level === n && floorFit(p.sex ?? '', given))) ?? floor.first ?? floor.levels[0]);
  const [own, setOwn] = useState<FloorSex>(onLevel ? '' : 'f');
  const kind = given ?? own;
  const pins = every.filter((p) => floorFit(p.sex ?? '', kind));
  const [all, setAll] = useState(true);
  // 出口（帰りの時間帯だけ・日本語版だけ）：「🚪 出口」を押すと、トイレの代わりにゲートを出す
  const exitNow = useExitNow(), gates = !onLevel && ja && exitNow?.floor === floor.key ? EXITS[floor.key] ?? [] : [];
  const [wantExit, setWantExit] = useState(exitOnly), exit = wantExit && gates.length > 0;
  const gateLevels = floor.levels.filter((n) => gates.some((g) => g.floor === n));
  /** ゲートのいちばん多い階 */
  const toExit = () => { setWantExit(true); if (!gateLevels.includes(level)) setLevel([...gateLevels].sort((a, b) => gates.filter((g) => g.floor === b).length - gates.filter((g) => g.floor === a).length)[0]); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (exitOnly && gates.length) toExit(); }, [gates.length > 0]);
  const pick = (id: number) => { if (id < 0) pickExit(gates[-id - 1].name); else onPick(id); };
  const share = exit && ahead ? undefined : exit ? { main: '出口の混み具合を、みんなで共有しよう！', sub: '出たゲートを押して、混み具合を選ぶだけ' } : say;
  const crop = useRef<[number, number, number, number] | null>(null);
  const pz = usePanZoom(floor.w, floor.h, setAll, pick, main ? crop : undefined);
  const pickKind = (k: FloorSex) => {
    setWantExit(false);
    (onKind ?? setOwn)(k);
    // いまの階に1つも無い種類なら、ある階へ移る
    const left = every.filter((p) => floorFit(p.sex ?? '', k));
    if (left.length && !left.some((p) => p.level === level || p.level === 0)) setLevel(floor.levels.find((n) => left.some((p) => p.level === n)) ?? level);
  };
  const lv = (n: number) => floorLabel(n, ja);
  // 全体を見ているとき、「列は？」がほかの札・トイレの印と重なる所は出さない。9か所以上の階は、札だらけになるので1つも出さない（どちらも寄ると出る）
  const shown = exit ? [] : pins.filter((p) => p.level === level || p.level === 0);
  const tight = new Set<number>(), dn = new Set<number>(), put: { x: number; y: number; w: number }[] = [], k = Math.min(320 / floor.w, 330 / floor.h);
  const asks = (p: FloorPin) => p.html.includes('mk-badge ask');
  // 公演中の大きな図：印と札の大きさは、その階のトイレの数で決める。札がほかの札・印と重なるときは印の下へ、それでも重なる「列は？」は出さない（寄ると出る）
  const [fit, setFit] = useState({ k: 0, x: 0, y: 0 }), mk = fit.k, size = !main ? '' : shown.length <= 5 ? 'm1' : shown.length <= 10 ? 'm2' : 'm3';
  const R = size === 'm1' ? 17 : size === 'm2' ? 14 : 11, BW = size === 'm1' ? 76 : size === 'm2' ? 66 : 56, BH = size === 'm1' ? 36 : size === 'm2' ? 32 : 28;
  if (main && mk) {
    const boxes: number[][] = [[fit.x, fit.y, fit.x + 88, fit.y + 42]], hit = (a: number[], b: number[]) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
    for (const p of [...shown.filter((x) => !asks(x)), ...shown.filter(asks)]) {
      if (!p.html.includes('mk-badge')) continue;
      const x = p.x * mk, y = p.y * mk, w = asks(p) ? BW * .66 : BW, h = asks(p) ? BH * .62 : BH;
      const up = [x - w / 2, y - R - 3 - h, x + w / 2, y - R - 3], low = [x - w / 2, y + R + 3, x + w / 2, y + R + 3 + h];
      const bad = (b: number[]) => boxes.some((o) => hit(o, b)) || shown.some((o) => o !== p && hit([o.x * mk - R, o.y * mk - R, o.x * mk + R, o.y * mk + R], b));
      if (!bad(up)) boxes.push(up); else if (!bad(low)) { dn.add(p.id); boxes.push(low); } else if (asks(p)) tight.add(p.id); else boxes.push(up);
    }
  }
  if (!main) for (const p of [...shown.filter((x) => !asks(x)), ...shown.filter(asks)]) {
    if (!p.html.includes('mk-badge')) continue;
    const x = p.x * k, y = p.y * k, w = asks(p) ? 36 : 60;
    if (asks(p) && (shown.length > 8 || put.some((o) => Math.abs(o.x - x) < (o.w + w) / 2 && Math.abs(o.y - y) < 24) || shown.some((o) => o !== p && Math.abs(o.x * k - x) < 24 && y - o.y * k > 4 && y - o.y * k < 28))) tight.add(p.id); else put.push({ x, y, w });
  }
  // 全体を見ているとき、近いゲートの札が重ならないように、少しずつ離す（寄ると本当の位置）
  const doors = !exit ? [] : spreadExits(gates.map((g, i) => ({ ...g, id: -i - 1, c: exitNow!.of[g.name] ?? null })).filter((g) => g.floor === level)
    .map((g) => ({ ...g, w: Math.max(g.c ? 84 : 0, 40 + [...g.short].reduce((n, ch) => n + (ch > '\u007f' ? 13 : 8), 0)) })), k, floor.w, floor.h);
  // 女性用・男性用のタブはどの会場にも出す（公式の図で分かれていなくても・運営者の判断 2026-12-27）。♿ は多目的・共用だけの所がある会場だけ。見くらべの画面は、分かれている種類だけ・もう一度押すと全部
  const has = (k: FloorSex) => floor.toilets.some((x) => floorSex(x) === k), split = has('f') || has('m');
  const kinds = (['f', 'm', 'u'] as FloorSex[]).filter((k) => (k !== 'u' && !onLevel) || has(k));
  useEffect(() => { onLevel?.(level); }, [level, onLevel]);
  // 図のまわりの余白を切る（描いた線と、この階のトイレの印が全部入る範囲）
  useLayoutEffect(() => {
    const svg = pz.canvas.current?.querySelector('svg'), b = pz.box.current;
    if (!main || !svg || !b) return;
    const r = svg.getBBox(), at = every.filter((p) => p.level === level || p.level === 0);
    const k0 = Math.min(b.clientWidth / Math.max(1, r.width), b.clientHeight / Math.max(1, r.height)) || .4, mx = 42 / k0, my = 56 / k0;
    const x0 = Math.min(r.x - 6, ...at.map((p) => p.x - mx)), y0 = Math.min(r.y - 6, ...at.map((p) => p.y - my)), x1 = Math.max(r.x + r.width + 6, ...at.map((p) => p.x + mx)), y1 = Math.max(r.y + r.height + 6, ...at.map((p) => p.y + 24 / k0));
    crop.current = [x0, y0, x1, y1];
    const fk = Math.min(b.clientWidth / (x1 - x0), b.clientHeight / (y1 - y0));
    setFit({ k: fk, x: ((x0 + x1) / 2) * fk - b.clientWidth / 2, y: ((y0 + y1) / 2) * fk - b.clientHeight / 2 }); // x・y＝枠の左上（「⤢ 大きく」のボタンに札を重ねない）
    pz.refit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!main, level, every.length]);
  // 下の一覧から選んだトイレの階へ移る
  const sel = main?.sel ?? null;
  useEffect(() => {
    const p = sel ? every.find((x) => x.id === sel) : undefined;
    if (!p) return;
    if (p.level && p.level !== level) { setLevel(p.level); pz.whole(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel]);
  const dot = (n: number) => { const l = pins.filter((p) => p.level === n && p.lv != null).map((p) => p.lv!); return l.length ? levelColor(Math.min(...l)) : undefined; };
  return (
    <>
      {onClose && <div className="sheet-xbar"><button type="button" className="sheet-x" aria-label={ja ? '閉じる' : 'Close'} onClick={onClose}>✕</button></div>}
      {!onLevel && !noTitle && <h3 className="vf-title">{ja ? (floor.title ?? floor.venue) : floor.en}{exitOnly ? 'の出口' : FT.title[lang]}</h3>}
      {share && <p className="vf-share"><b>{share.main}</b><small>{share.sub}</small></p>}
      <div className={`vf-lv${floor.levels.length > 4 ? " many" : ""}`} role="group" aria-label={ja ? '階' : 'Floor'}>
        {(exit ? gateLevels : floor.levels).map((n) => (
          <button key={n} type="button" className={level === n ? 'on' : ''} aria-pressed={level === n} onClick={() => setLevel(n)}>
            {lv(n)}<small>{exit ? `${gates.filter((g) => g.floor === n).length}か所` : ja && floor.levels.length <= 5 ? `${pins.filter((p) => p.level === n).length}か所` : pins.filter((p) => p.level === n).length}</small>
            {main && !exit && <i aria-hidden style={{ background: dot(n) ?? '#d6d1c4' }} />}
          </button>
        ))}
      </div>
      {!exit && !main && <div className={`vf-jump${(JUMPS[floor.key] ?? []).length === 4 ? " four" : ""}`}>
        {(JUMPS[floor.key] ?? []).map((j) => <button key={j.ja} type="button" onClick={() => { if (j.level) setLevel(j.level); pz.region(j.at); }}>{ja ? j.ja : j.en}</button>)}
      </div>}
      {!exitOnly && kinds.length > 0 && <>
        {ask && !exit && <p className="vf-ask">{FT.askSex[lang]}</p>}
        <div className="vf-kinds" role="group">{kinds.map((k) => <button key={k} type="button" className={`k-${k}${kind === k && !exit ? ' on' : ''}`} aria-pressed={kind === k && !exit} aria-label={k === 'u' ? FT.multi[lang] : undefined} onClick={() => pickKind(onLevel && kind === k ? '' : k)}>{k === 'u' ? <span className="fl-sex s-u"><i aria-hidden dangerouslySetInnerHTML={{ __html: floorIcon('u', 19) }} /></span> : <SexMark sex={k} lang={lang} />}</button>)}{gates.length > 0 && <button type="button" className={`k-x${exit ? ' on' : ''}`} aria-pressed={exit} onClick={toExit}><span aria-hidden><Ico n="exit" /></span>出口</button>}</div>
        {onLevel ? kind && <FloorOnly kind={kind} n={pins.length} lang={lang} onClear={() => pickKind('')} />
          : exit ? null : kind === 'u' ? <FloorOnly kind={kind} n={pins.length} lang={lang} /> : !split && <p className="vf-unsplit">{FT.unsplit[lang]}</p>}
      </>}
      {exit && <p className="vf-unsplit">{ahead && '混み具合は、終わるころから出ます。'}公演によって使えない出口があります</p>}
      <div className={`vf-box ${size}`}>
        <div className="vf-scroll" ref={pz.box} role="group" aria-label={ja ? '館内図' : 'Floor map'}>
          <div className="vf-canvas whole" ref={pz.canvas} style={{ '--w': `${floor.w}px`, '--h': `${floor.h}px` } as CSSProperties}>
            <svg viewBox={`0 0 ${floor.w} ${floor.h}`} aria-hidden="true">{Draw && <Draw ja={ja} level={level} />}</svg>
            {shown.map((p) => (
              <button key={p.id} type="button" data-id={p.id} className={`vf-pin ${p.side ?? ''}${tight.has(p.id) ? ' tight' : ''}${dn.has(p.id) ? ' dn' : ''}${sel === p.id ? ' sel' : ''}`} style={{ '--x': `${p.x}px`, '--y': `${p.y}px` } as CSSProperties} aria-label={p.title} onClick={() => onPick(p.id)}>
                <span dangerouslySetInnerHTML={{ __html: p.html }} /><em>{p.label}</em>
              </button>
            ))}
            {doors.map((g) => (
              <button key={g.id} type="button" data-id={g.id} className="vf-pin vx" style={{ '--x': `${g.x}px`, '--y': `${g.y}px`, '--dx': `${Math.round(g.dx)}px`, '--dy': `${Math.round(g.dy)}px` } as CSSProperties} aria-label={`${g.name}${g.c ? `：${g.c.report.label}` : ''}`} onClick={() => pick(g.id)}>
                <span className="vx-b" style={{ borderColor: g.c && !g.c.stale ? levelColor(g.c.report.level) : '#94a3b8' }}>
                  {!(ahead && !g.c) && <span className={`vx-s${!g.c ? ' ask' : g.c.stale ? ' old' : ''}`} style={g.c && !g.c.stale ? { background: levelColor(g.c.report.level) } : undefined}>{g.c ? `${g.c.stale ? '⚠️ ' : ''}${g.c.report.label}` : '列は？'}</span>}<Ico n="exit" />{g.short}
                </span>
              </button>
            ))}
          </div>
        </div>
        {onBig && <button type="button" className="vf-whole vf-big" onClick={onBig}>⤢ {FT.big[lang]}</button>}
        {!all && <button type="button" className="vf-whole" onClick={pz.whole}>{FT.whole[lang]}</button>}
        {!exit && !main && <span className="vf-hint">👆 {FT.zoom[lang]}</span>}
      </div>
      {children}
      {!onLevel && <>
        {!exit && <p className="vf-note">{FT.num[lang]}</p>}
        <p className="vf-note small">{FT.own[lang]}{ja ? '' : ' '}{floor.posted && <>{ja ? 'もと：' : 'Based on: '}{FT.posted[lang]}／</>}<a href={floor.guide} target="_blank" rel="noopener noreferrer">{floor.posted ? FT.site[lang] : FT.official[lang]} ↗</a>{ja ? `（${mo}/${d} 確認）` : ` (${mo}/${d})`}</p>
      </>}
    </>
  );
}
