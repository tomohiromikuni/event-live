import type { ReactNode } from 'react';
import { ARENA, flat, koAt, pmAt } from '@/lib/venueFloorArenas';

/**
 * 有名な会場の館内図（運営者の依頼 2026-12-26）。公式の図の色・アイコン・細かい線は使わず、位置だけを合わせた簡単な線で描く。
 * 場所の数字は公式の図の上の点（lib/venueFloorArenas.ts の fit で館内図に合わせる＝トイレの印と同じ合わせ方）
 */
const INK = '#1b1530', SOFT = '#4b4560', PALE = '#8a849b', HALL = '#fff3c4', SEAT = '#f1eefb', FIELD = '#e6eddd';
type P = { ja: boolean; level: number };
type Txt = { s?: number; c?: string; w?: number; a?: 'start' | 'middle' | 'end' };
const kit = (key: keyof typeof ARENA, level: number, ja: boolean) => {
  const v = ARENA[key], f = v.fit[level] ?? Object.values(v.fit)[0];
  const X = (x: number) => v.cx + (x - f.ox) * f.k, Y = (y: number) => v.cy + (y - f.oy) * f.k;
  return {
    X, Y, k: f.k, cx: v.cx, cy: v.cy,
    t: (x: number, y: number, a: string, b: string, o: Txt = {}) => <text key={`${a}${x}${y}`} x={X(x)} y={Y(y) + 5} fontSize={o.s ?? 13} fontWeight={o.w ?? 700} fill={o.c ?? SOFT} textAnchor={o.a ?? 'middle'}>{ja ? a : b}</text>,
    poly: (pts: number[][], fill: string, o: { sw?: number; so?: number } = {}) => <path key={pts.join()} d={`M${pts.map(([x, y]) => `${X(x)},${Y(y)}`).join(' L')} Z`} fill={fill} stroke={INK} strokeWidth={o.sw ?? 2} strokeOpacity={o.so ?? 1} strokeLinejoin="round" />,
    box: (x0: number, y0: number, x1: number, y1: number, fill: string, r = 4) => <rect key={`${x0}${y0}`} x={X(x0)} y={Y(y0)} width={(x1 - x0) * f.k} height={(y1 - y0) * f.k} rx={r} fill={fill} stroke={INK} strokeWidth={2} />,
  };
};

/** バンテリンドーム ナゴヤ：丸いドーム。2階はゲートと通路の番号・ゲートの外の3か所も */
export function Vantelin({ ja, level }: P) {
  const { t, X, Y, cx, cy, box } = kit('vantelin', level, ja);
  const ring = (r: number, fill: string, o = 1) => <circle cx={cx} cy={cy} r={r} fill={fill} stroke={INK} strokeWidth={2} strokeOpacity={o} />;
  const gates: [string, number, number][] = [['1', 683, 1350], ['2', 130, 1030], ['3', 130, 410], ['4', 548, 85], ['5', 683, 66], ['6', 818, 85], ['7', 1236, 410], ['8', 1236, 1030]];
  const aisles: [string, number, number][] = [['48', 652, 335], ['28', 722, 335], ['43', 392, 462], ['23', 975, 462], ['41', 330, 604], ['21', 1036, 604], ['37', 352, 900], ['17', 1015, 900], ['35', 428, 1000], ['15', 940, 1000], ['31', 646, 1090], ['11', 722, 1090]];
  return (
    <>
      {ring(300, HALL)}{ring(level === 2 ? 212 : 205, '#fff')}{ring(level === 2 ? 182 : 178, FIELD, 0.35)}
      <text x={cx} y={cy - 4} fontSize={22} fontWeight={900} fill={INK} textAnchor="middle">{ja ? 'グラウンド' : 'Field'}</text>
      <text x={cx} y={cy + 22} fontSize={13} fontWeight={700} fill={SOFT} textAnchor="middle">{ja ? '（公演の日はアリーナ席）' : '(floor seats at concerts)'}</text>
      <text x={cx} y={cy - 142} fontSize={13} fontWeight={700} fill={SOFT} textAnchor="middle">{ja ? '外野' : 'Outfield'}</text><text x={cx} y={cy + 152} fontSize={13} fontWeight={700} fill={SOFT} textAnchor="middle">{ja ? 'バックネット裏' : 'Home plate'}</text>
      <text x={cx - 140} y={cy + 50} fontSize={13} fontWeight={700} fill={SOFT} textAnchor="middle">{ja ? '3塁側' : '3B side'}</text><text x={cx + 140} y={cy + 50} fontSize={13} fontWeight={700} fill={SOFT} textAnchor="middle">{ja ? '1塁側' : '1B side'}</text>
      {level === 2 && <>
        {gates.map(([n, x, y]) => <g key={n}><circle cx={X(x)} cy={Y(y)} r={15} fill={INK} /><text x={X(x)} y={Y(y) + 6} fontSize={17} fontWeight={900} fill="#fff" textAnchor="middle">{n}</text></g>)}
        {t(683, 1395, '（丸の数字＝ゲート）', '(circled = gates)', { s: 12, c: PALE })}
        {aisles.map(([n, x, y]) => t(x, y, n, n, { s: 12, c: PALE, w: 500 }))}
        {box(135, 40, 340, 225, '#fff')}{t(236, 62, '東チケット売場', 'East tickets', { s: 12 })}
        {box(-125, 1010, 90, 1205, '#fff')}{t(-17, 1032, '北チケット売場', 'North tickets', { s: 12 })}
        {box(1210, 1075, 1420, 1265, '#fff')}{t(1312, 1097, 'プリズマクラブ横', 'Prisma Club', { s: 12 })}
      </>}
      {level === 3 && <>{t(661, 285, 'アリーナビューレストラン', 'Arena View Restaurant')}{t(1122, 700, 'ドラゴンズワールド', 'Dragons World', { s: 11 })}{t(1130, 868, '大幸横丁', 'Daiko Yokocho', { s: 12 })}{t(200, 822, 'Kids Room', 'Kids Room', { s: 11 })}</>}
      {level === 4 && <><text x={cx} y={36} fontSize={14} fontWeight={700} fill={INK} textAnchor="middle">{ja ? 'プライム席の方の階です' : 'Floor for Prime seat holders'}</text>{t(535, 100, 'プライム・ボックス', 'Prime Box', { s: 12 })}{t(100, 560, 'ツイン', 'Twin', { s: 12 })}{t(970, 560, 'ツイン', 'Twin', { s: 12 })}{t(535, 862, 'プライム1', 'Prime 1', { s: 12 })}</>}
      {level === 5 && <>{t(335, 505, '78', '78', { c: PALE })}{t(1085, 505, '58', '58', { c: PALE })}{t(225, 675, '76・77', '76–77', { c: PALE })}{t(1190, 675, '56・57', '56–57', { c: PALE })}{t(330, 960, '74', '74', { c: PALE })}{t(1090, 960, '54', '54', { c: PALE })}{t(709, 1115, '71・51', '71 / 51', { c: PALE })}</>}
    </>
  );
}

/** 横浜アリーナ：四角い建物と、だ円の客席 */
export function Yokoari({ ja, level }: P) {
  const { t, X, Y, k, box } = kit('yokoari', level, ja);
  const oval = (cx: number, cy: number, w: number, h: number, fill: string, o = 1) => <rect x={X(cx - w / 2)} y={Y(cy - h / 2)} width={w * k} height={h * k} rx={(h * k) / 2} fill={fill} stroke={INK} strokeWidth={2} strokeOpacity={o} />;
  if (level === 1) return (
    <>
      {box(4, 40, 705, 583, '#fffdf5', 10)}{oval(354, 215, 363, 170, FIELD)}{t(354, 205, 'センター席', 'Center seats', { s: 20, w: 900, c: INK })}{t(354, 235, '（1階）', '(1F)', {})}
      {box(4, 377, 126, 487, HALL)}{box(583, 377, 705, 487, HALL)}{t(354, 470, '入口は下の側', 'Entrance is at the bottom', { c: PALE })}
      {t(65, 512, '西', 'West', { s: 16, w: 900, c: INK })}{t(645, 512, '南', 'South', { s: 16, w: 900, c: INK })}
    </>
  );
  if (level === 2) return (
    <>
      {box(717, 59, 1423, 763, '#fffdf5', 6)}
      {oval(1070, 411, 660, 456, '#fff')}{oval(1070, 411, 632, 428, SEAT)}{oval(1070, 411, 370, 166, FIELD)}
      {([[717, 59], [1270, 59], [717, 700], [1270, 700]] as const).map(([x, y]) => box(x, y, x + 153, y + 63, HALL))}
      {t(1070, 411, 'アリーナ席の階', 'Arena seats', { s: 20, w: 900, c: INK })}
      {([['A', 1070, 565], ['B', 853, 512], ['C', 853, 312], ['D', 1070, 257], ['E', 1290, 312], ['F', 1290, 512]] as const).map(([n, x, y]) => t(x, y, n, n, { s: 26, w: 900 }))}
      {t(1070, 725, 'エントランス', 'Entrance', { s: 15, w: 900, c: INK })}{t(1070, 90, 'センテニアルホール', 'Centennial Hall', { c: PALE })}
    </>
  );
  return (
    <>
      {box(23, 812, 683, 1470, '#fffdf5', 6)}{oval(353, 1141, 704, 510, '#fff')}{oval(353, 1141, 662, 470, SEAT)}{oval(353, 1141, 610, 420, '#fff')}
      {([[23, 812], [510, 812], [23, 1412], [510, 1412]] as const).map(([x, y]) => box(x, y, x + 173, y + 58, HALL))}
      {t(353, 1141, 'スタンド席の階', 'Stand seats', { s: 20, w: 900, c: INK })}
      {([['北', 'North', 150, 1035], ['東', 'East', 556, 1035], ['西', 'West', 150, 1240], ['南', 'South', 556, 1240]] as const).map(([a, b, x, y]) => t(x, y, a, b, { s: 24, w: 900 }))}
      {t(353, 1440, '（入口側）', '(entrance side)', { c: PALE })}
    </>
  );
}

/** Kアリーナ横浜：扇形。5つの階で形が少しずつちがう */
export function KArena({ ja, level }: P) {
  const { t, poly, box } = kit('karena', level, ja);
  const stage = (x: number, y: number) => <>{box(x - 65, y - 21, x + 65, y + 21, '#fff')}{t(x, y, 'ステージ', 'Stage', { s: 17, w: 900, c: INK })}</>;
  if (level === 1) return <>
    {poly([[262, 74], [428, 74], [552, 262], [430, 342], [260, 342], [138, 262]], HALL)}{poly([[262, 74], [428, 74], [497, 184], [402, 246], [288, 246], [194, 184]], SEAT)}{stage(345, 107)}
    {t(345, 185, 'アリーナ席', 'Arena seats', { s: 17, w: 900 })}{t(345, 318, 'LEVEL 1 のロビー', 'LEVEL 1 lobby', { c: PALE })}</>;
  if (level === 3) return <>
    {poly([[948, 74], [1143, 74], [1308, 322], [1170, 414], [1170, 443], [1116, 443], [1116, 473], [975, 473], [975, 443], [921, 443], [921, 414], [783, 322]], HALL)}{poly([[948, 74], [1143, 74], [1262, 252], [1136, 323], [954, 323], [828, 252]], SEAT)}{stage(1045, 107)}
    {t(1045, 284, 'ロアースタンド', 'Lower Stand', { s: 17, w: 900 })}{t(990, 345, '302', '302')}{t(1100, 345, '303', '303')}
    {t(1045, 452, 'メインエントランス', 'Main Entrance', { s: 15, w: 900, c: INK })}{t(800, 380, 'ノースエントランス', 'North Entrance', { s: 12 })}{t(1290, 380, 'サウスエントランス', 'South Entrance', { s: 12 })}{t(812, 325, '授乳室', 'Nursing', { s: 11, c: PALE })}</>;
  if (level === 4) return <>
    {poly([[137, 812], [250, 886], [242, 908], [448, 908], [440, 886], [553, 812], [606, 890], [461, 985], [426, 985], [426, 946], [387, 946], [387, 985], [303, 985], [303, 946], [264, 946], [264, 985], [232, 985], [84, 890]], HALL)}
    {t(345, 927, 'LEVEL 4（トイレの階）', 'LEVEL 4 (toilet floor)', { s: 15, w: 900, c: INK })}{t(345, 968, '階段', 'Stairs', { c: PALE })}{t(345, 780, '左右とも、いちばんトイレの数が多い所です', 'The most stalls are here, on both sides', { s: 14 })}</>;
  if (level === 5) return <>
    {poly([[960, 641], [1133, 641], [1312, 916], [1265, 946], [1280, 973], [1169, 1046], [1118, 1046], [1118, 1064], [973, 1064], [973, 1046], [922, 1046], [810, 971], [826, 946], [779, 916]], HALL)}{poly([[960, 641], [1133, 641], [1262, 842], [1134, 928], [958, 928], [830, 842]], SEAT)}{stage(1045, 673)}
    {t(1045, 902, 'ミドルスタンド', 'Middle Stand', { s: 17, w: 900 })}{([['501', 828, 880], ['504', 933, 950], ['509', 1160, 950], ['512', 1264, 880]] as const).map(([n, x, y]) => t(x, y, n, n))}{t(1045, 1042, 'LOUNGE 5', 'LOUNGE 5', { s: 14 })}{t(1045, 962, 'ふつうのトイレは4階と3階・7階へ', 'Regular toilets: go to 4F, 3F or 7F', { s: 12 })}</>;
  return <>
    {poly([[220, 1224], [470, 1224], [636, 1476], [457, 1593], [427, 1593], [427, 1638], [263, 1638], [263, 1593], [232, 1593], [54, 1476]], HALL)}{poly([[272, 1227], [418, 1227], [564, 1452], [440, 1532], [250, 1532], [126, 1452]], SEAT)}{stage(345, 1257)}
    {t(345, 1500, 'アッパースタンド', 'Upper Stand', { s: 17, w: 900 })}{t(345, 1618, 'Arena Bar 7', 'Arena Bar 7', { s: 14 })}{t(112, 1497, '701', '701')}{t(577, 1497, '712', '712')}{t(222, 1565, '704', '704')}{t(470, 1565, '709', '709')}</>;
}

/** 大阪城ホール：ななめのだ円 */
export function OsakaJo({ ja, level }: P) {
  const { t, X, Y, k, box, poly } = kit('osakajo', level, ja);
  const o = level === 1 ? [952, 750] : [1025, 712];
  const pill = (sx: number, sy: number, fill: string, op = 1) => {
    const p = (x: number, y: number) => `${X(o[0] + (x - 952) * sx)},${Y(o[1] + (y - 750) * sy)}`;
    return <path d={`M${p(965, 457)} L${p(1330, 665)} C${p(1500, 765)} ${p(1440, 1083)} ${p(1095, 1083)} C${p(1040, 1083)} ${p(985, 1068)} ${p(940, 1043)} L${p(574, 835)} C${p(404, 735)} ${p(464, 417)} ${p(809, 417)} C${p(864, 417)} ${p(920, 432)} ${p(965, 457)} Z`} fill={fill} stroke={INK} strokeWidth={2} strokeOpacity={op} />;
  };
  const doors: [string, number, number][] = [['01', 745, 1215], ['05', 1140, 1326], ['10', 1664, 1139], ['16', 1835, 632], ['20', 1590, 370], ['24', 1305, 205], ['28', 905, 97], ['33', 385, 285], ['38', 194, 650], ['42', 380, 1003], ['46', 672, 1173]];
  return (
    <>
      {level === 1 ? <>
        {poly([[0, 295], [122, 172], [270, 282], [168, 372]], '#fff')}{poly([[1892, 1193], [1770, 1316], [1622, 1206], [1724, 1116]], '#fff')}
        {pill(1.74, 1.82, '#fffdf5')}{pill(1.42, 1.56, HALL)}{pill(1.24, 1.28, '#fff')}{pill(1, 1, FIELD, 0.4)}
        {t(952, 750, 'アリーナ', 'Arena', { s: 26, w: 900, c: INK })}{t(140, 285, '西出口', 'West exit', { w: 900, c: INK })}{t(1752, 1228, '東出口', 'East exit', { w: 900, c: INK })}
        {([['1', 1050, 1195], ['2', 1460, 1045], ['3', 1538, 706], ['4', 849, 305], ['5', 439, 456], ['6', 365, 793]] as const).map(([n, x, y]) => <g key={n}><rect x={X(x) - 13} y={Y(y) - 13} width={26} height={26} rx={6} fill={INK} /><text x={X(x)} y={Y(y) + 6} fontSize={16} fontWeight={900} fill="#fff" textAnchor="middle">{n}</text></g>)}
        {t(952, 805, '（四角の数字＝アリーナの入口）', '(numbers = Arena entrances)', { s: 12, c: PALE })}
      </> : <>
        {poly([[1408, 82], [1683, 257], [1540, 355], [1340, 230]], '#fff')}{poly([[498, 1075], [710, 1195], [612, 1298], [399, 1175]], '#fff')}{poly([[1360, 1290], [1510, 1230], [1545, 1300], [1390, 1370]], HALL)}{poly([[1845, 843], [1926, 847], [1898, 942], [1820, 930]], HALL)}
        {pill(1.74, 1.82, '#fffdf5')}{pill(1.5, 1.55, SEAT)}{pill(1, 1, '#fff')}
        {t(1025, 712, 'スタンド席の階', 'Stand seats', { s: 22, w: 900, c: INK })}{t(1500, 240, '北玄関', 'North Lobby', { s: 15, w: 900, c: INK })}{t(552, 1200, '南玄関', 'South Lobby', { s: 15, w: 900, c: INK })}
        {doors.map(([n, a, b]) => [n, 1025 + (a - 1025) * 0.94, 712 + (b - 712) * 0.93] as const).map(([n, x, y]) => <g key={n}><circle cx={X(x)} cy={Y(y)} r={k * 22} fill={INK} /><text x={X(x)} y={Y(y) + 4.5} fontSize={12} fontWeight={700} fill="#fff" textAnchor="middle">{n}</text></g>)}
        {t(1025, 765, '（丸の数字＝扉の番号）', '(circled = door numbers)', { s: 12, c: PALE })}
        {t(1025, 815, '2階のトイレは2か所だけ。多くは1階にあります', 'Only two on 2F – most toilets are on 1F', { s: 13 })}
      </>}
    </>
  );
}

/** エスコンフィールド：五角形に近い球場 */
export function Escon({ ja, level }: P) {
  const { t, X, Y, poly } = kit('escon', level, ja);
  const base = level === 1 ? { x: 1497, y: 870 } : level === 2 ? { x: 453, y: 697 } : { x: 1477, y: 742 };
  const s = level === 1 ? 0.94 : 1; // 階で公式の図の大きさがちがう
  const f = (x: number, y: number) => [base.x + x * s, base.y + y * s];
  const seat = (p: string, x: number, y: number) => t(x, y, p, p, { s: 12, c: PALE, w: 500 });
  const outer = level === 1 ? [[1105, 335], [1190, 335], [1497, 250], [1840, 340], [1925, 410], [1925, 950], [1905, 1040], [1720, 1210], [1580, 1210], [1580, 1165], [1435, 1165], [1435, 1210], [1285, 1210], [1120, 1045], [1120, 990], [1065, 900], [1065, 640], [1105, 640]]
    : level === 2 ? [[60, 290], [150, 175], [265, 138], [340, 230], [365, 235], [365, 185], [508, 185], [508, 235], [560, 235], [615, 130], [830, 200], [880, 270], [880, 545], [935, 545], [935, 640], [892, 700], [892, 860], [880, 1045], [350, 1045], [80, 1045], [80, 830], [62, 720]]
      : [[1090, 300], [1187, 205], [1290, 185], [1330, 300], [1610, 300], [1665, 183], [1850, 230], [1905, 320], [1905, 860], [1850, 930], [1665, 1115], [1290, 1115], [1100, 920], [1080, 830], [1050, 715], [1050, 545], [1090, 545]];
  return (
    <>
      {poly(outer, HALL)}
      {poly([f(-75, -455), f(75, -455), f(320, -225), f(320, 20), f(75, 225), f(-75, 225), f(-320, 20), f(-320, -225)], SEAT)}
      {poly([f(-75, -430), f(75, -430), f(290, -215), f(270, -60), f(75, 135), f(-75, 135), f(-270, -60), f(-290, -215)], FIELD, { so: 0.4 })}
      <path d={`M${X(base.x)},${Y(base.y + 76 * s)} L${X(base.x + 92 * s)},${Y(base.y - 16 * s)} L${X(base.x)},${Y(base.y - 108 * s)} L${X(base.x - 92 * s)},${Y(base.y - 16 * s)} Z`} fill="#fff" stroke={INK} strokeOpacity={0.35} strokeWidth={2} />
      <text x={X(base.x)} y={Y(base.y - 230 * s)} fontSize={22} fontWeight={900} fill={INK} textAnchor="middle">{ja ? 'グラウンド' : 'Field'}</text>
      <text x={X(base.x - 190 * s)} y={Y(base.y + 5)} fontSize={13} fontWeight={700} fill={SOFT} textAnchor="middle">{ja ? '3塁側' : '3B side'}</text><text x={X(base.x + 190 * s)} y={Y(base.y + 5)} fontSize={13} fontWeight={700} fill={SOFT} textAnchor="middle">{ja ? '1塁側' : '1B side'}</text>
      {level === 1 && <>{t(1340, 325, 'TOWER 11', 'TOWER 11', { w: 900, c: INK })}{t(1140, 775, 'F NEOBANK GATE', 'F NEOBANK GATE', { s: 11, w: 900, c: INK })}{t(1508, 1190, 'Fulltech GATE', 'Fulltech GATE', { w: 900, c: INK })}{t(1852, 425, 'リポビタン GATE', 'Lipovitan GATE', { s: 11, w: 900, c: INK })}
        {t(1858, 495, 'ベビールーム', 'Baby room', { s: 11 })}{seat('139', 1160, 711)}{seat('132', 1262, 925)}{seat('125', 1497, 1032)}{seat('118', 1735, 925)}{seat('111', 1836, 711)}{seat('104', 1664, 480)}{seat('144', 1330, 463)}</>}
      {level === 2 && <>{t(230, 200, 'TOWER 11', 'TOWER 11', { w: 900, c: INK })}{t(882, 610, 'Coca-Cola GATE', 'Coca-Cola GATE', { s: 11, w: 900, c: INK })}{seat('201', 590, 212)}{seat('206', 685, 325)}{seat('213', 795, 606)}{seat('219', 705, 820)}{seat('225', 452, 950)}{seat('231', 200, 815)}{seat('243', 262, 300)}</>}
      {level === 3 && <>{t(1225, 268, 'TOWER 11', 'TOWER 11', { w: 900, c: INK })}{t(1105, 600, 'テラス', 'Terrace')}{t(1110, 845, 'ベビールーム', 'Baby room', { s: 11 })}{seat('307', 1752, 378)}{seat('315', 1828, 717)}{seat('320', 1700, 869)}{seat('325', 1477, 1003)}{seat('330', 1270, 889)}{seat('337', 1128, 653)}</>}
      <text x={465} y={Y(level === 1 ? 1262 : level === 2 ? 1100 : 1160)} fontSize={12} fontWeight={500} fill={PALE} textAnchor="middle">{ja ? '（図の数字＝座席のブロック）' : '(numbers = seat sections)'}</text>
    </>
  );
}

/** 味の素スタジアム：だ円のコンコース1つ */
export function Ajinomoto({ ja }: P) {
  const { t, X, Y, k } = kit('ajinomoto', 99, ja);
  const oval = (rx: number, ry: number, fill: string, o = 1, n = 2.6) => {
    const pt = Array.from({ length: 73 }, (_, i) => { const a = (i * Math.PI) / 36, c = Math.cos(a), s = Math.sin(a); return `${(X(427) + rx * k * Math.sign(c) * Math.abs(c) ** (2 / n)).toFixed(1)},${(Y(402) + ry * k * Math.sign(s) * Math.abs(s) ** (2 / n)).toFixed(1)}`; });
    return <path d={`M${pt.join(' L')} Z`} fill={fill} stroke={INK} strokeWidth={2} strokeOpacity={o} />;
  };
  const g = { s: 14, w: 900, c: INK }, b: [string, number, number][] = [['B39', 293, 228], ['B34', 432, 222], ['B30', 565, 230], ['S25', 652, 310], ['S22', 672, 398], ['S19', 655, 480], ['M14', 578, 565], ['M9', 450, 580], ['M6', 335, 575], ['M1', 245, 545], ['N50', 195, 480], ['N47', 180, 398], ['N44', 200, 310]];
  return (
    <>
      {oval(372, 288, HALL, 1, 2.3)}{oval(304, 220, SEAT)}{oval(190, 125, FIELD, 0.4)}
      <rect x={X(317)} y={Y(333)} width={220 * k} height={138 * k} fill="none" stroke={INK} strokeOpacity={0.3} strokeWidth={2} /><line x1={X(427)} x2={X(427)} y1={Y(333)} y2={Y(471)} stroke={INK} strokeOpacity={0.3} strokeWidth={2} />
      {t(427, 402, 'ピッチ', 'Pitch', { s: 24, w: 900, c: INK })}{b.map(([n, x, y]) => t(x, y, n, n, { s: 13, c: PALE }))}
      {t(427, 252, 'バックスタンド', 'Back stand')}{t(427, 548, 'メインスタンド', 'Main stand')}{t(222, 440, '北サイド', 'North', { s: 12 })}{t(632, 440, '南サイド', 'South', { s: 12 })}
      {t(238, 78, 'バック3ゲート', 'Back Gate 3', g)}{t(427, 78, 'バック2ゲート', 'Back Gate 2', g)}{t(620, 78, 'バック1ゲート', 'Back Gate 1', g)}
      {t(427, 712, 'メイン2〜4ゲート（飛田給駅の側）', 'Main Gates 2–4 (Tobitakyu Station side)', g)}
      {t(65, 215, '北1ゲート', 'North Gate 1', g)}{t(65, 560, '北2ゲート', 'North Gate 2', g)}{t(790, 215, '南2ゲート', 'South Gate 2', g)}{t(790, 560, '南1ゲート', 'South Gate 1', g)}
    </>
  );
}

/** 東京ビッグサイト：公式の斜めの絵を、真上から見た簡単な図に直したもの。1〜4階は全部の棟、6〜8階は会議棟だけ */
export function BigSight({ ja, level }: P) {
  const { t, poly } = kit('bigsight', level, ja);
  type S = [number, number, number, number]; // 左・上・右・下（真上から見た点）
  const b = ([x0, y0, x1, y1]: S, fill: string) => poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], fill);
  const hall = (r: S, a: string, e: string, on = true) => <g key={a} opacity={on ? 1 : 0.45}>{b(r, on ? HALL : '#fff')}{t((r[0] + r[2]) / 2, on ? (r[1] + r[3]) / 2 : r[1] < 500 ? r[1] + 28 : r[3] - 28, a, e, { s: on ? 20 : 15, w: 900, c: INK })}</g>;
  const p = (list: [number, number][], sh: string, fill: string) => poly(list.map(([x, y]) => flat(x, y, sh)), fill);
  if (level >= 6) {
    const at = (x: number, y: number) => flat(x, y, String(level));
    const lab = (x: number, y: number, a: string) => { const [u, v] = at(x, y); return t(u, v, a, a, { s: 15 }); };
    // 角が4つの向きに出た形（辺の真ん中が少しへこむ）。8階はへこみなし
    const [cx, cy, h, n] = level === 8 ? [...at(1236, 188), 89, 0] : level === 7 ? [...at(1233, 383), 78, 14] : [...at(1231, 634), 66, 14];
    const g = 16, sq = (w: number): [number, number][] => [[cx - w, cy - w], [cx + w, cy - w], [cx + w, cy + w], [cx - w, cy + w]];
    const cross: [number, number][] = n ? [[-h, -h], [-g, -h], [-g, n - h], [g, n - h], [g, -h], [h, -h], [h, -g], [h - n, -g], [h - n, g], [h, g], [h, h], [g, h], [g, h - n], [-g, h - n], [-g, h], [-h, h], [-h, g], [n - h, g], [n - h, -g], [-h, -g]].map(([u, v]) => [cx + u, cy + v]) : sq(h);
    return <>
      {poly(cross, HALL)}
      {level === 8 && poly(sq(58), '#fff')}
      {level === 8 && <>{lab(1306, 161, '801〜803')}{lab(1290, 208, '804・805')}</>}
      {level === 7 && <>{poly(sq(26), SEAT)}{(() => { const [u, v] = at(1232, 383); return t(u, v, '国際会議場', 'Int’l Conf. Room', { s: 16, w: 900, c: INK }); })()}{lab(1130, 390, '701・702')}{lab(1238, 318, '703')}</>}
      {level === 6 && <>{poly(sq(26), SEAT)}{lab(1231, 634, '605〜608')}{lab(1190, 657, '601〜604')}{lab(1268, 613, '609・610')}</>}
      <text x={480} y={42} fontSize={18} fontWeight={900} fill={INK} textAnchor="middle">{ja ? `会議棟 ${level}階` : `Conference Tower ${level}F`}</text>
    </>;
  }
  const one = level === 1, four = level === 4;
  return <>
    {/* 東展示棟 */}
    <g opacity={level <= 2 ? 1 : 0.45}>
      {b([1093, 407, 1552, 762], one ? '#fffdf5' : '#fff')}
      {hall([1158, 407, 1290, 530], '東3', 'E3', one)}{hall([1290, 407, 1421, 530], '東2', 'E2', one)}{hall([1421, 407, 1552, 530], '東1', 'E1', one)}
      {hall([1093, 612, 1225, 762], '東6', 'E6', one)}{hall([1225, 612, 1356, 762], '東5', 'E5', one)}{hall([1356, 612, 1492, 762], '東4', 'E4', one)}
      {p([[111, 823], [145, 803], [340, 775], [415, 815], [253, 908]], '1', one ? HALL : '#fff')}{p([[375, 772], [495, 755], [533, 782], [440, 822]], '1', one ? HALL : '#fff')}{t(960, 710, '東7', 'E7', { s: one ? 20 : 15, w: 900, c: INK })}{t(1066, 500, '東8', 'E8', { s: one ? 17 : 13, w: 900, c: INK })}
      {level === 2 && b([1080, 530, 1590, 612], HALL)}{t(one ? 1200 : 1290, 571, '東の通路', 'East gallery', { s: 13 })}
    </g>
    {/* 会議棟 */}
    <g opacity={level <= 2 ? 1 : 0.45}>
      {level === 2 && poly([[1590, 560], [1810, 560], [1810, 602], [1590, 602]], HALL)}
      {b([1805, 443, 2112, 776], level <= 2 ? HALL : '#fff')}{t(2020, 475, '会議棟', 'Conf. Tower', { s: 20, w: 900, c: INK })}
      {one && <>{b([1690, 560, 1790, 640], HALL)}{t(1740, 625, 'レストラン', 'Restaurants', { s: 11 })}</>}
      {level === 2 && t(1960, 690, '（エントランスプラザ）', '(Entrance Plaza)', { s: 13 })}
    </g>
    {/* 西展示棟 */}
    <g opacity={one || four ? 1 : 0.45}>
      {b([1802, 177, 2089, 363], one || four ? '#fffdf5' : '#fff')}
      {one || four ? <>{poly(four ? [[1802, 251], [1879, 251], [1879, 363], [1802, 363]] : [[1802, 177], [1944, 177], [1944, 250], [1879, 250], [1879, 363], [1802, 363]], HALL)}{poly(four ? [[1802, 177], [2010, 177], [2010, 251], [1802, 251]] : [[1944, 177], [2089, 177], [2089, 363], [2009, 363], [2009, 250], [1944, 250]], HALL)}
        {four ? t(1840, 310, '西3', 'W3', { s: 20, w: 900, c: INK }) : t(1840, 320, '西1', 'W1', { s: 20, w: 900, c: INK })}{four ? t(1906, 214, '西4', 'W4', { s: 20, w: 900, c: INK }) : t(2050, 325, '西2', 'W2', { s: 20, w: 900, c: INK })}</> : t(1945, 270, '西', 'West', { s: 15, w: 900, c: INK })}
    </g>
    {/* 南展示棟 */}
    {level === 2 && poly([[2089, 105], [2130, 105], [2130, 470], [2089, 470]], HALL)}
    {b([2000, -84, 2110, 8], one || four ? HALL : '#fff')}{b([2000, 8, 2110, 105], one || four ? HALL : '#fff')}{t(2030, -40, four ? '南4' : '南2', four ? 'S4' : 'S2', { s: one || four ? 18 : 14, w: 900, c: INK })}{t(2030, 60, four ? '南3' : '南1', four ? 'S3' : 'S1', { s: one || four ? 18 : 14, w: 900, c: INK })}
    {level === 3 ? b([2020, 60, 2140, 150], HALL) : <>{b([1984, 105, 2140, 150], HALL)}{!one && b([2110, -150, 2140, 150], HALL)}</>}{b([2000, -170, 2110, -92], '#fff')}{t(2020, -152, 'P3', 'P3', { s: 13, w: 900, c: INK })}
    {t(1430, 40, '4つの建物は2階の通路でつながっています', 'All halls are connected on 2F', { s: 16 })}
    {level === 3 && t(1430, 90, '3階は南展示棟だけ', '3F: South Halls only', { s: 16 })}
  </>;
}

/** 有明アリーナ：四角いメインアリーナ。数字はゲートの番号 */
export function Ariake({ ja, level }: P) {
  const { t, X, Y, poly, box } = kit('ariake', level, ja);
  const big = { s: 20, w: 900, c: INK }, gates = (g: [string, number, number][]) => g.map(([n, x, y]) => <g key={n}><rect x={X(x) - 15} y={Y(y) - 12} width={30} height={24} rx={6} fill={INK} /><text x={X(x)} y={Y(y) + 6} fontSize={15} fontWeight={900} fill="#fff" textAnchor="middle">{n}</text></g>);
  if (level === 1) return <>
    {box(68, 230, 738, 676, '#fffdf5', 10)}{poly([[68, 230], [582, 230], [582, 676], [68, 676]], SEAT, { so: 0.4 })}
    {poly([[167, 316], [503, 316], [530, 343], [530, 562], [503, 589], [167, 589], [140, 562], [140, 343]], '#fff')}{t(330, 440, 'メインアリーナ', 'Main Arena', big)}{t(330, 466, '（1階はアリーナ席へ入る人の階）', '(1F: for arena-floor seats)', {})}
    {gates([['6', 634, 258], ['5', 634, 648]])}{t(700, 453, '広場', 'Lobby', { c: PALE })}
  </>;
  if (level === 2) return <>
    {box(182, 136, 700, 650, HALL, 10)}{poly([[232, 218], [635, 218], [635, 570], [232, 570]], SEAT, { so: 0.4 })}{poly([[290, 280], [545, 280], [573, 308], [573, 480], [545, 508], [290, 508], [264, 480], [264, 308]], '#fff')}
    {t(419, 385, 'メインアリーナ', 'Main Arena', big)}{t(419, 408, '（この階のゲートは1〜10番）', '(Gates 1-10)', {})}{t(207, 448, '入口', 'Entrance', { s: 16, w: 900, c: INK })}
    {gates([['9', 342, 155], ['8', 496, 155], ['10', 207, 268], ['7', 650, 268], ['1', 207, 519], ['4', 650, 519], ['2', 342, 632], ['3', 496, 632]])}
  </>;
  if (level === 3) return <>
    {poly([[225, 126], [625, 126], [709, 210], [709, 570], [625, 655], [225, 655], [141, 570], [141, 210]], HALL)}{box(208, 212, 645, 572, SEAT)}{box(265, 215, 588, 570, '#fff')}{t(425, 385, 'メインアリーナ', 'Main Arena', big)}{t(425, 412, '（この階のゲートは11〜27番）', '(Gates 11-27)', {})}
    {gates([['21', 261, 147], ['19', 424, 147], ['17', 587, 147], ['22', 156, 314], ['23', 156, 390], ['24', 156, 466], ['15', 698, 314], ['14', 698, 390], ['13', 698, 466], ['26', 261, 636], ['12', 587, 636]])}
  </>;
  return <>
    {box(251, 185, 711, 610, HALL, 10)}{box(362, 268, 600, 526, '#fff')}{t(481, 392, 'メインアリーナ', 'Main Arena', big)}{t(481, 414, '（この階のゲートは28〜33番）', '(Gates 28-33)', {})}
    {gates([['33', 270, 270], ['32', 428, 230], ['31', 534, 230], ['28', 428, 565], ['29', 534, 565], ['30', 696, 526]])}
  </>;
}

/** ポートメッセなごや：第1〜第3展示館（右が北）。第1展示館は入口の側を上にして近くに描く */
export function PortMesse({ ja, level }: P) {
  const { t, poly } = kit('portmesse', level, ja);
  const b = (h: 1 | 2 | 3, x0: number, y0: number, x1: number, y1: number, fill: string, o = {}) => poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => pmAt(h, x, y)), fill, o);
  const g = { s: 22, w: 900, c: INK }, two = level === 2;
  return <>
    <g opacity={two ? 0.4 : 1}>
      {b(3, 26, 79, 300, 623, '#fffdf5')}{b(3, 52, 79, 275, 623, two ? '#fff' : HALL)}{t(0, 0, '第3展示館', 'Hall 3', g)}{t(66, -64, '← 入口', '← Entrance', { s: 12 })}{t(66, 1, '← 入口', '← Entrance', { s: 12 })}
      {b(2, 70, 22, 413, 573, '#fffdf5')}{b(2, 104, 47, 376, 535, two ? '#fff' : HALL)}{t(223, 89, '第2展示館', 'Hall 2', g)}{t(223, 42, '入口（ロビー）▼', 'Entrance ▼', { s: 12 })}
      {t(108, 72, '← 交流センター →', '← Main Hall →', { s: 13 })}
    </g>
    {two && t(120, 20, '2階があるのは第1展示館だけ', '2F: Exhibition Hall 1 only', { s: 16, w: 900, c: INK })}
    {b(1, 206, 50, 843, 410, '#fffdf5')}{two ? b(1, 206, 87, 843, 375, '#fff') : (['A', 'B', 'C', 'D'] as const).map((n, i) => { const e = [206, 418, 525, 631, 843]; return <g key={n}>{b(1, e[i], 87, e[i + 1], 375, HALL)}{t(pmAt(1, (e[i] + e[i + 1]) / 2, 231)[0], 262, `ホール${n}`, `Hall ${n}`, { s: 16, w: 900, c: INK })}</g>; })}
    {t(two ? 120 : 12, two ? 250 : 232, two ? '第1展示館（ホールの上）' : '第1展示館', 'Exhibition Hall 1', g)}
    {t(120, 352, '第1展示館は、本当はもっと離れています（入口・歩行者デッキの側が上）', 'Hall 1 is actually farther away (entrance side is up)', { s: 14 })}{t(150, -60, '図の右が北（第2・第3展示館）', 'North is right (Halls 2-3)', { s: 12, c: PALE, a: 'start' })}
  </>;
}

/** マリンメッセ福岡A館：1階は多目的展示室、2階はまわりの通路（海のモール・山のモール） */
export function MarineMesse({ ja, level }: P) {
  const { t, box, poly } = kit('marinemesse', level, ja);
  const g = { s: 22, w: 900, c: INK };
  if (level === 1) return <>
    {poly([[180, 4], [957, 4], [957, 948], [872, 948], [872, 905], [796, 905], [796, 965], [726, 965], [726, 994], [454, 994], [454, 965], [385, 965], [385, 925], [315, 925], [315, 941], [180, 941]], '#fffdf5')}{box(331, 103, 845, 792, HALL)}
    {t(588, 420, '多目的展示室', 'Exhibition hall', g)}{t(588, 860, 'エントランスロビー', 'Entrance lobby', { s: 17, w: 900, c: INK })}{t(588, 1022, '▲ 入口', '▲ Entrance', { s: 15, w: 900 })}
  </>;
  return <>
    {poly([[186, 4], [319, 4], [319, 69], [396, 69], [396, 4], [784, 4], [784, 69], [928, 69], [928, 22], [963, 22], [963, 990], [797, 990], [797, 1052], [385, 1052], [385, 990], [186, 990]], HALL)}{poly([[347, 191], [836, 191], [854, 270], [854, 800], [836, 844], [338, 844], [327, 800], [327, 270]], '#fff')}
    {t(590, 510, '1階の展示室の上', 'Above the 1F hall', g)}{box(444, 28, 617, 108, '#fff')}{t(530, 68, '大会議室', 'Conference Rm', { s: 13 })}{t(252, 530, '海のモール', 'Oceans Mall', { s: 15, w: 900, c: INK })}{t(910, 530, '山のモール', 'Mountain Mall', { s: 15, w: 900, c: INK })}{t(590, 945, 'エントランスロビーの上', 'Above the lobby', { s: 15 })}
  </>;
}

/** 北九州メッセ：1階のA〜C展示場（上が入口＝北） */
export function KitaMesse({ ja, level }: P) {
  const { t, box } = kit('kitamesse', level, ja);
  const g = { s: 22, w: 900, c: INK };
  return <>
    {box(255, 236, 1157, 1307, '#fffdf5')}{([['A', 325, 628], ['B', 628, 936], ['C', 936, 1238]] as const).map(([n, a, b]) => <g key={n}>{box(311, a, 943, b, HALL)}{t(627, (a + b) / 2, `${n}展示場`, `Hall ${n}`, g)}</g>)}
    {t(680, 288, 'エントランスホール', 'Entrance hall', { s: 16, w: 900, c: INK })}{t(590, 205, '▼ 入口', '▼ Entrance', { s: 15, w: 900 })}{t(1050, 380, 'レストスペースA', 'Rest space A', { s: 11 })}{t(700, 1280, 'ユーティリティースペース', 'Utility space', { s: 12 })}
    {t(1065, 1345, 'AIM の側 →', 'AIM side →', { s: 13, c: PALE })}
  </>;
}

/** 阪神甲子園球場：上が外野（スコアボード）、下がネット裏。内野・アルプスと外野は、球場の中ではつながっていない */
export function Koshien({ ja, level }: P) {
  const { t, X, Y, poly } = kit('koshien', level, ja);
  const at = (part: 'in' | 'out', pts: number[][]) => pts.map(([x, y]) => koAt(part, level, x, y));
  const mir = (pts: number[][], c: number) => pts.map(([x, y]) => [2 * c - x, y]).reverse();
  // 外野：左半分の外側 → 右 → 内側（右から左へ）
  const oOut = level === 3 ? [[165, 240], [195, 180], [240, 122], [330, 62], [430, 32], [528, 20]] : level === 2 ? [[165, 478], [230, 372], [310, 298], [430, 252], [522, 240]] : [[165, 712], [215, 612], [280, 545], [350, 505], [440, 480], [528, 472]];
  const oIn = level === 3 ? [[258, 246], [300, 196], [380, 136], [450, 110], [528, 100]] : level === 2 ? [[253, 480], [300, 420], [390, 360], [470, 332], [522, 322]] : [[255, 702], [300, 645], [360, 600], [440, 566], [528, 552]];
  // 内野・アルプス：外側 → 右 → 内側
  const iOut = level === 3 ? [[187, 28], [240, 235], [262, 290], [300, 350], [350, 400], [410, 432], [487, 440], [487, 460]] : [[190, 425], [234, 640], [285, 745], [345, 800], [410, 830], [485, 832], [485, 845]];
  const iIn = level === 3 ? [[240, 15], [328, 185], [360, 270], [410, 325], [480, 357]] : [[245, 412], [330, 590], [370, 670], [420, 720], [490, 750]];
  const C = 586, D = 592, g = { s: 14, w: 900, c: INK };
  const o1 = [[185, 430], [240, 582], [312, 568], [258, 412]].map(([x, y]) => [x, y - 395]); // 1階のアルプス（2階の真下の位置）
  const fix = (o: number[][], i: number[][], c: number) => [...o, ...mir(o, c), ...mir(i, c).reverse(), ...[...i].reverse()]; // 外側をひと回り → 内側を戻る
  return (
    <>
      <path d={`M${X(262)},${Y(20)} Q${X(585)},${Y(-240)} ${X(908)},${Y(20)} L${X(835)},${Y(190)} L${X(760)},${Y(300)} L${X(680)},${Y(345)} L${X(490)},${Y(345)} L${X(410)},${Y(300)} L${X(335)},${Y(190)} Z`} fill={FIELD} stroke={INK} strokeOpacity={0.3} strokeWidth={2} />
      <path d={`M${X(585)},${Y(300)} L${X(665)},${Y(220)} L${X(585)},${Y(140)} L${X(505)},${Y(220)} Z`} fill="#fff" stroke={INK} strokeOpacity={0.35} strokeWidth={2} />
      {poly(at('out', fix(oOut, oIn, D)), HALL)}
      {level === 1 ? <>{poly(o1, HALL)}{poly(mir(o1, C), HALL)}</> : poly(at('in', fix(iOut, iIn, C)), HALL)}
      {t(585, 30, 'グラウンド', 'Field', { s: 22, w: 900, c: INK })}{t(585, -145, '外野席', 'Outfield seats', g)}
      {t(400, 130, '3塁側', '3B side')}{t(770, 130, '1塁側', '1B side')}
      {t(level === 1 ? 247 : 238, 98, 'アルプス', 'Alps', { s: 12 })}{t(level === 1 ? 925 : 934, 98, 'アルプス', 'Alps', { s: 12 })}
      {level === 1 ? <>{t(585, 400, '1階のトイレは、外野と', '1F toilets: outfield and', { s: 15 })}{t(585, 424, 'アルプス（1・2・13・14号門）だけ', 'Alps seats (Gates 1, 2, 13, 14) only', { s: 15 })}</> : t(585, level === 3 ? 410 : 398, 'ネット裏', 'Behind home plate', g)}
      {t(640, -280, '外野と、内野・アルプスは、球場の中ではつながっていません', 'Outfield and infield/Alps areas are not connected inside', { s: 13, c: PALE })}
    </>
  );
}

/** 横浜スタジアム：上が外野（関内駅・日本大通り駅の側）、下がネット裏。左右の外にウィング席 */
export function Hamasta({ ja, level }: P) {
  const { t, X, Y, k, poly } = kit('hamasta', level, ja);
  const ring = (y: number, r: number, fill: string, o = 1) => <circle cx={X(750)} cy={Y(y)} r={r * k} fill={fill} stroke={INK} strokeWidth={2} strokeOpacity={o} />;
  const g = { s: 14, w: 900, c: INK }, no = { s: 11, c: PALE, w: 500 };
  const gates: [string, number, number][] = level === 1 ? [['7', 492, 440], ['8', 1021, 440]] : level === 2 ? [['1', 1146, 893], ['2', 1036, 1057], ['3', 931, 1131], ['4', 568, 1131], ['5', 463, 1057], ['6', 396, 978], ['9', 1215, 640], ['10', 1150, 519], ['11', 299, 693], ['12', 323, 578]] : [];
  const aisle: [string, number, number][] = level === 1 ? [['26', 474, 548], ['27', 573, 443], ['28', 661, 410], ['29', 838, 410], ['30', 925, 443], ['31', 1025, 548]] : level === 2 ? [['25', 512, 660], ['23', 505, 737], ['1', 988, 660], ['3', 995, 737], ['13', 750, 990]]
    : level === 3 ? [['24', 431, 668], ['22', 446, 752], ['2', 1068, 668], ['4', 1053, 752]] : [['14', 670, 1040], ['12', 828, 1040], ['61', 330, 760], ['64', 340, 540], ['51', 1167, 760], ['56', 1119, 472]];
  const wing = (s: 1 | -1) => (s < 0 ? [[303, 502], [404, 545], [366, 630], [352, 720], [356, 790], [268, 810], [261, 700], [275, 590]] : [[1123, 427], [1045, 478], [1105, 580], [1140, 690], [1141, 786], [1217, 803], [1238, 700], [1228, 575], [1180, 490]]);
  return (
    <>
      {level === 1 && poly([[218, 583], [292, 583], [272, 670], [218, 670]], '#fffdf5')}{level === 1 && poly([[325, 540], [410, 560], [1060, 510], [1155, 424], [1445, 706], [1338, 812], [775, 1373], [723, 1373], [135, 784], [186, 740], [270, 810], [290, 650]], '#fffdf5')}
      {level === 2 && poly([[215, 668], [285, 555], [330, 470], [410, 385], [500, 337], [555, 362], [760, 324], [1030, 370], [1065, 364], [1140, 432], [1155, 424], [1445, 706], [1338, 812], [750, 1398], [135, 784], [186, 740], [320, 870]], '#fffdf5')}
      {level < 3 ? ring(757, 380, HALL) : <>{ring(722, 340, HALL)}{poly(wing(-1), HALL)}{poly(wing(1), HALL)}{poly([[597, 1026], [903, 1026], [917, 1062], [857, 1117], [642, 1117], [580, 1062]], '#fffdf5')}</>}
      {ring(700, 272, SEAT)}
      <path d={`M${X(486)},${Y(650)} A${272 * k},${272 * k} 0 0 1 ${X(1014)},${Y(650)} L${X(905)},${Y(765)} L${X(830)},${Y(955)} L${X(670)},${Y(955)} L${X(595)},${Y(765)} Z`} fill={FIELD} stroke={INK} strokeOpacity={0.35} strokeWidth={2} />
      <path d={`M${X(750)},${Y(908)} L${X(836)},${Y(820)} L${X(750)},${Y(735)} L${X(664)},${Y(820)} Z`} fill="#fff" stroke={INK} strokeOpacity={0.35} strokeWidth={2} />
      {t(750, 600, 'グラウンド', 'Field', { s: 22, w: 900, c: INK })}{t(640, 700, '3塁側', '3B side')}{t(860, 700, '1塁側', '1B side')}
      {gates.map(([n, x, y]) => <g key={n}><circle cx={X(x)} cy={Y(y)} r={14} fill={INK} /><text x={X(x)} y={Y(y) + 5} fontSize={14} fontWeight={900} fill="#fff" textAnchor="middle">{n}</text></g>)}
      {aisle.map(([n, x, y]) => t(x, y, n, n, no))}
      {level === 1 && <>{t(750, 395, 'DREAM GATE', 'DREAM GATE', g)}{t(750, 1270, '個室観覧席の入口', 'Suite entrance', { s: 12 })}{poly([[237, 680], [287, 680], [279, 800], [232, 770]], HALL)}</>}
      {level === 2 && <>{t(750, 405, 'DREAM GATE STAND', 'DREAM GATE STAND', { s: 12, w: 900, c: INK })}{t(215, 1000, 'STAR SIDE（3塁側）', 'Star Side (3B)', { s: 12, w: 900, c: INK })}{t(750, 1250, 'BAYSTORE HOME', 'BAYSTORE HOME', { s: 12 })}</>}
      {level > 2 && <>{t(300, 465, 'レフトウィング席', 'Wing Star Side', g)}{t(1185, 395, 'ライトウィング席', 'Wing Bay Side', g)}{t(750, 1085, '個室観覧席', 'Suites', { s: 12 })}</>}
      {level === 4 && t(750, 1165, 'ウィング席の4階にはトイレがありません（おむつ替え・授乳だけ）', 'No toilets on 4F of the Wing seats (baby care only)', { s: 13 })}
      <text x={level < 3 ? 175 : 460} y={level < 3 ? 770 : 808} fontSize={12} fontWeight={500} fill={PALE} textAnchor="middle">{ja ? (level < 3 ? '（黒丸＝ゲート・小さい数字＝通路）' : '（小さい数字＝通路）') : level < 3 ? '(black circles = gates, small numbers = aisles)' : '(small numbers = aisles)'}</text>
    </>
  );
}

/** GMOアリーナさいたま：建物と、公式の「スタジアムモード」の客席。メインアリーナのときは右側の客席が左へ動く */
export function SaitamaArena({ ja, level }: P) {
  const { t, X, Y, k, poly } = kit('ssa', level, ja);
  const out: Record<number, number[][]> = {
    1: [[26, 150], [205, 67], [500, 9], [544, 9], [544, 455], [525, 456], [30, 372]],
    2: [[11, 150], [129, 92], [423, 14], [556, 0], [556, 202], [596, 202], [596, 275], [556, 275], [556, 372], [578, 372], [578, 419], [556, 419], [556, 488], [511, 497], [35, 396], [9, 376]],
    3: [[53, 126], [123, 108], [535, 2], [559, 26], [596, 24], [592, 175], [562, 179], [570, 230], [555, 285], [512, 332], [470, 379], [468, 438], [453, 450], [123, 384], [47, 361]],
    4: [[55, 106], [217, 47], [447, 41], [470, 12], [594, 2], [596, 153], [558, 155], [562, 208], [517, 314], [500, 355], [482, 423], [217, 364], [50, 338]],
    5: [[24, 200], [50, 130], [100, 85], [160, 58], [284, 27], [417, 30], [434, 2], [478, 3], [530, 32], [562, 77], [573, 133], [568, 190], [542, 246], [478, 319], [440, 396], [377, 404], [260, 390], [164, 347], [90, 295], [40, 245]],
  };
  const seat: Record<number, [number, number, number, number]> = { 1: [283, 237, 320, 225], 2: [283, 240, 395, 285], 3: [318, 230, 390, 275], 4: [318, 213, 400, 255], 5: [312, 208, 412, 258] };
  const [sx, sy, sw, sh] = seat[level] ?? seat[1], g = { s: 14, w: 900, c: INK };
  const gate = (x: number, y: number, n: string) => t(x, y, n, n.replace('ゲート', ' Gate'), g);
  return (
    <>
      {poly(out[level] ?? out[1], HALL)}
      <g transform={`rotate(-7 ${X(sx)} ${Y(sy)})`}><rect x={X(sx - sw / 2)} y={Y(sy - sh / 2)} width={sw * k} height={sh * k} rx={90 * k} fill={SEAT} stroke={INK} strokeWidth={2} />
        <rect x={X(sx - sw / 2 + 70)} y={Y(sy - sh / 2 + 60)} width={(sw - 140) * k} height={(sh - 120) * k} rx={14} fill={FIELD} stroke={INK} strokeOpacity={0.35} strokeWidth={2} /></g>
      {t(sx, sy, 'アリーナ', 'Arena', { s: 22, w: 900, c: INK })}
      {level === 1 && <>{gate(585, 114, 'S1ゲート')}{gate(585, 270, 'S2ゲート')}{gate(215, 440, 'Wゲート')}{t(585, 190, 'けやきひろば', 'Keyaki Hiroba', { s: 12 })}{t(505, 340, '展示ホール', 'Exhibition', { s: 12 })}</>}
      {level === 2 && <>{gate(500, 62, 'Bゲート')}{gate(576, 240, 'Cゲート')}{gate(500, 452, 'Aゲート')}{t(330, 432, 'キッズルーム', 'Kids room', { s: 11 })}</>}
      {level === 4 && <>{gate(20, 228, 'Nゲート')}{t(545, 75, 'TOIRO', 'TOIRO', { s: 12 })}</>}
      <text x={465} y={722} fontSize={13} fontWeight={700} fill={SOFT} textAnchor="middle">{ja ? '客席の形は催しで変わります。図はスタジアムの形のときで、' : 'Seating changes by event. This shows the stadium layout;'}</text>
      <text x={465} y={742} fontSize={13} fontWeight={700} fill={SOFT} textAnchor="middle">{ja ? 'メインアリーナの形のときは、東側のトイレが左へ寄ります' : 'in the main-arena layout, the east-side toilets move left'}</text>
    </>
  );
}

/** 日本武道館：八角形。1階は客席の外のロビー、2階は東・西・南のロビーにトイレ */
export function Budokan({ ja, level }: P) {
  const { t, X, Y, poly, cx, cy } = kit('budokan', level, ja);
  const one = level === 1, T = Math.tan(Math.PI / 8);
  // 図の点ではなく、館内図の大きさ（真ん中から辺まで）で描く八角形
  const oct = (r: number, fill: string, o = 1) => <path key={r} d={`M${[[-T, -1], [T, -1], [1, -T], [1, T], [T, 1], [-T, 1], [-1, T], [-1, -T]].map(([x, y]) => `${cx + x * r},${cy + y * r}`).join(' L')} Z`} fill={fill} stroke={INK} strokeWidth={2} strokeOpacity={o} strokeLinejoin="round" />;
  const at = (dx: number, dy: number, a: string, b: string, o: Txt = {}) => <text key={a + dx} x={cx + dx} y={cy + dy + 5} fontSize={o.s ?? 13} fontWeight={o.w ?? 700} fill={o.c ?? SOFT} textAnchor={o.a ?? 'middle'}>{ja ? a : b}</text>;
  const seats: [number, number, string, string][] = [[0, -1, '北', 'N'], [0.707, -0.707, '北東', 'NE'], [1, 0, '東', 'E'], [0.707, 0.707, '南東', 'SE'], [0, 1, '南', 'S'], [-0.707, 0.707, '南西', 'SW'], [-1, 0, '西', 'W'], [-0.707, -0.707, '北西', 'NW']];
  const big = { s: 15, w: 900, c: INK };
  return (
    <>
      {!one && ([[-1, -1, '北西', 'NW'], [1, 1, '南東', 'SE'], [-1, 1, '南西', 'SW']] as [number, number, string, string][]).map(([x, y, a, b]) => (
        <g key={a}><rect x={cx + x * 262 - 42} y={cy + y * 262 - 48} width={84} height={96} fill="#fffdf5" stroke={INK} strokeWidth={2} transform={`rotate(${x * y > 0 ? -45 : 45} ${cx + x * 262} ${cy + y * 262})`} />{at(x * 278, y * 276 - 7, a, b, { s: 12 })}{at(x * 278, y * 276 + 8, '大階段', 'stairs', { s: 12 })}</g>))}
      {!one && oct(330, '#fffdf5')}{oct(301, HALL)}{oct(one ? 254 : 258, SEAT)}{oct(one ? 177 : 185, FIELD, 0.5)}
      {seats.map(([x, y, a, b]) => at(x * (one ? 215 : 221), y * (one ? 215 : 221), a, b, { s: 16, w: 900, c: SOFT }))}
      {at(0, -8, 'アリーナ', 'Arena', { s: 26, w: 900, c: INK })}{at(0, 18, '（地下2階・大道場）', '(B2F)', { s: 13, c: PALE })}
      {one ? <>
        {/* トイレの部屋（ななめの3つの角。北西には無い） */}
        {poly([[846, 953], [886, 915], [987, 1016], [947, 1056]], '#fff')}{poly([[975, 1657], [1002, 1684], [876, 1810], [849, 1783]], '#fff')}{poly([[137, 1657], [110, 1684], [236, 1810], [263, 1783]], '#fff')}
        {at(0, -320, '北口玄関', 'North entrance', big)}{at(0, 322, '南口玄関', 'South entrance', big)}{at(312, 0, '東口玄関', 'East ent.', { ...big, a: 'start' })}{at(-312, 0, '西口玄関', 'West ent.', { ...big, a: 'end' })}
        {at(0, -278, '北ロビー', 'North Lobby')}{at(0, 278, '南ロビー', 'South Lobby')}
        {at(-198, -198, '売店', 'Shops', { s: 12 })}
      </> : <>
        {[-1, 1].map((x) => [-1, 1].map((y) => <path key={`${x}${y}`} d={`M${cx + x * 301},${cy + y * 24} L${cx + x * 273},${cy + y * 36} L${cx + x * 273},${cy + y * 108} L${cx + x * 301},${cy + y * 120} Z`} fill="#fff" stroke={INK} strokeWidth={2} strokeLinejoin="round" />))}
        {[-1, 1].map((x) => <path key={x} d={`M${cx + x * 14},${cy + 301} L${cx + x * 26},${cy + 273} L${cx + x * 100},${cy + 273} L${cx + x * 112},${cy + 301} Z`} fill="#fff" stroke={INK} strokeWidth={2} strokeLinejoin="round" />)}
        {at(0, -278, '北ロビー', 'North Lobby')}{at(0, 318, '南ロビーの外の通路', 'Outer walkway', { s: 12 })}{at(338, 0, '東ロビー', 'East Lobby', { ...big, a: 'start' })}{at(-338, 0, '西ロビー', 'West Lobby', { ...big, a: 'end' })}
      </>}
    </>
  );
}

/** TOYOTA ARENA TOKYO：3階（入口）・4階・5階（スカイラウンジ）。下がメインゲート */
export function ToyotaArena({ ja, level }: P) {
  const { t, X, Y, poly, k } = kit('toyota', level, ja);
  const rr = (x0: number, y0: number, x1: number, y1: number, r: number, fill: string, o = 1) => <rect key={x0} x={X(x0)} y={Y(y0)} width={(x1 - x0) * k} height={(y1 - y0) * k} rx={r * k} fill={fill} stroke={INK} strokeWidth={2} strokeOpacity={o} />;
  const nums = (g: [string, number, number][]) => g.map(([n, x, y]) => t(x, y, n, n, { s: 12 }));
  const big = { s: 22, w: 900, c: INK }, gate = { s: 16, w: 900, c: INK };
  if (level === 3) return <>
    {rr(296, 101, 1504, 1107, 400, HALL)}{rr(405, 295, 1395, 1000, 290, SEAT)}{rr(655, 451, 1145, 758, 20, '#fff')}
    {poly([[330, 362], [420, 240], [540, 150], [700, 103], [1100, 103], [1240, 135], [1338, 190], [1225, 345], [1100, 297], [700, 297], [580, 345], [508, 432]], '#fffdf5')}
    {t(900, 200, 'スイートエリア', 'Suites', { s: 15 })}{t(900, 600, 'アリーナ', 'Arena', big)}{t(900, 1062, 'メインゲート', 'Main Gate', gate)}
    {nums([['306', 530, 605], ['318', 1270, 605], ['311', 787, 900], ['312', 900, 900], ['313', 1013, 900]])}{t(1058, 972, '授乳室', 'Nursing', { s: 12 })}
  </>;
  if (level === 4) return <>
    {rr(296, 128, 1504, 1134, 400, HALL)}{rr(416, 248, 1384, 1015, 300, SEAT)}{rr(506, 338, 1294, 924, 210, '#fff')}
    {t(900, 630, 'アリーナ', 'Arena', big)}{t(900, 1085, 'メインゲートの上', 'Above Main Gate', { s: 14 })}
    {nums([['402', 773, 290], ['401', 900, 290], ['422', 1027, 290], ['407', 455, 690], ['417', 1345, 690], ['411', 773, 970], ['412', 900, 970], ['413', 1027, 970]])}
    {t(356, 700, '授乳室', 'Nursing', { s: 12 })}{t(1444, 700, '授乳室', 'Nursing', { s: 12 })}
  </>;
  return <>
    {rr(258, 110, 1543, 1181, 430, '#fffdf5')}{rr(481, 333, 1320, 958, 215, '#fff')}{t(900, 645, 'アリーナ', 'Arena', big)}
    {poly([[765, 1118], [1036, 1118], [1036, 1181], [765, 1181]], HALL)}{t(900, 1150, 'スカイラウンジ', 'Sky Lounge', { s: 14, w: 900, c: INK })}{t(665, 1075, 'エレベーター・階段', 'Elevator / stairs', { s: 12 })}
  </>;
}

/** みずほPayPayドーム福岡：丸いドーム。右がホームベース側（3ゲート）・左が外野側（7ゲート）・上が海側 */
export function PayPayDome({ ja, level }: P) {
  const { t, X, Y, k } = kit('paypay', level, ja);
  const oval = (x: number, y: number, rx: number, ry: number, fill: string, o = 1) => <ellipse key={`${x}${rx}`} cx={X(x)} cy={Y(y)} rx={rx * k} ry={ry * k} fill={fill} stroke={INK} strokeWidth={2} strokeOpacity={o} />;
  // だ円の帯（角度は右が0・下が90）
  const band = (x: number, y: number, rx: number, ry: number, from: number, to: number) => {
    const at = (d: number) => `${X(x + rx * Math.cos((d * Math.PI) / 180))},${Y(y + ry * Math.sin((d * Math.PI) / 180))}`;
    const d = `M${at(from)} A${rx * k},${ry * k} 0 ${to - from > 180 ? 1 : 0} 1 ${at(to)}`;
    return <g key={from} fill="none"><path d={d} stroke={INK} strokeWidth={70 * k} /><path d={d} stroke={HALL} strokeWidth={70 * k - 4} /></g>;
  };
  const field = (x: number, y: number) => <>{t(x, y - 8, 'グラウンド', 'Field', { s: 22, w: 900, c: INK })}{t(x + 88, y + 24, 'ホームベース側 →', 'Home side →', { s: 12 })}{t(x - 88, y + 24, '← 外野側', '← Outfield', { s: 12 })}</>;
  const sides = <>{t(445, 885, '1塁側・ライト', '1st base / right field', { s: 13 })}{t(445, 1115, '3塁側・レフト', '3rd base / left field', { s: 13 })}</>;
  const note = (a: string, b: string) => <text x={465} y={20} fontSize={13} fontWeight={700} fill={SOFT} textAnchor="middle">{ja ? a : b}</text>;
  if (level === 1) return <>{oval(470, 1017, 424, 428, HALL)}{oval(457, 965, 225, 212, FIELD, 0.5)}{field(457, 965)}{t(148, 962, 'Bゾーン', 'Zone B', { s: 14 })}{t(545, 1265, 'Aゾーン', 'Zone A', { s: 14 })}{note('グラウンドの階・まわりは駐車場', 'Field level, parking around it')}</>;
  if (level === 2) return <>{oval(452, 1050, 442, 432, HALL)}{oval(450, 985, 262, 235, '#fff', 0.5)}{t(450, 975, '駐車場の階', 'Parking level', { s: 22, w: 900, c: INK })}{t(450, 1015, '真ん中はグラウンドと客席', 'Field and seats in the middle', { s: 12 })}{note('トイレは、エスカレーター・エレベーターの近くです', 'Toilets are near the escalators and elevators')}</>;
  if (level === 3) {
    const gates: [string, number, number][] = [['1', 478, 606], ['2', 800, 716], ['3', 880, 985], ['4', 757, 1318], ['5', 404, 1392], ['6', 105, 1262], ['7', 3, 975], ['8', 215, 680]];
    const aisles: [string, number, number][] = [['3', 439, 652], ['4', 500, 657], ['8', 700, 765], ['12', 800, 961], ['13', 800, 1020], ['17', 690, 1224], ['21', 448, 1332], ['22', 382, 1330], ['31', 208, 748], ['25', 194, 1240]];
    return <>
      {oval(450, 991, 410, 381, HALL)}{oval(445, 990, 326, 311, SEAT, 0.4)}{oval(430, 970, 245, 225, FIELD, 0.35)}{field(430, 970)}
      {aisles.map(([n, x, y]) => t(x, y, n, n, { s: 13 }))}
      {gates.map(([n, x, y]) => <g key={n}><circle cx={X(x)} cy={Y(y)} r={14} fill={INK} /><text x={X(x)} y={Y(y) + 6} fontSize={16} fontWeight={900} fill="#fff" textAnchor="middle">{n}</text></g>)}
      {note('黒い丸＝ゲートの番号・小さい数字＝通路の番号', 'Black circles = gates, small numbers = aisles')}
    </>;
  }
  if (level === 4) return <>{oval(450, 1022, 322, 308, SEAT, 0.4)}{band(460, 1027, 358, 338, 95, 262)}{band(460, 1027, 358, 338, -51, 53)}{oval(430, 1000, 235, 215, FIELD, 0.35)}{field(430, 1000)}</>;
  return <>{oval(460, 1017, 322, 308, SEAT, 0.4)}{band(470, 1022, 358, 338, -145, 158)}{oval(440, 1000, 235, 215, FIELD, 0.35)}{field(440, 1000)}{sides}{note('チケットによっては入れない所があります', 'Some areas need a specific ticket')}</>;
}

/** 東京ドーム：丸い図。下がバックネット裏（22ゲート）・左が3塁側・右が1塁側・上が外野。角度は右が0・下が90 */
export function TokyoDome({ ja, level }: P) {
  const { t, cx, cy } = kit('tdome', level, ja);
  const at = (deg: number, r: number) => [r * Math.cos((deg * Math.PI) / 180), r * Math.sin((deg * Math.PI) / 180)] as const;
  /** 通路の帯（from〜to の角度・内側 r0・外側 r1） */
  const band = (from: number, to: number, r0: number, r1: number, fill: string, o = 1) => {
    const p = (d: number, r: number) => { const [x, y] = at(d, r); return `${cx + x},${cy + y}`; }, big = to - from > 180 ? 1 : 0;
    return <path key={`${from}${r0}`} d={`M${p(from, r1)} A${r1},${r1} 0 ${big} 1 ${p(to, r1)} L${p(to, r0)} A${r0},${r0} 0 ${big} 0 ${p(from, r0)} Z`} fill={fill} stroke={INK} strokeWidth={2} strokeOpacity={o} strokeLinejoin="round" />;
  };
  const gate = (n: number, deg: number, r = 334) => { const [x, y] = at(deg, r); return <g key={n}><rect x={cx + x - 21} y={cy + y - 13} width={42} height={26} rx={13} fill={INK} /><text x={cx + x} y={cy + y + 6} fontSize={16} fontWeight={900} fill="#fff" textAnchor="middle">{n}</text></g>; };
  const aisle = (n: string, deg: number, r = level === 1 ? 207 : 214) => { const [x, y] = at(deg, r); return t(x, y, n, n.replace('〜', '–'), { s: 12, c: PALE }); };
  const note = (a: string, b: string) => <text x={465} y={26} fontSize={13} fontWeight={700} fill={SOFT} textAnchor="middle">{ja ? a : b}</text>;
  const hall: [number, number][] = level === 1 ? [[8, 172]] : level === 2 ? [[-12, 192]] : level === 98 ? [[196, 344]] : level === 3 ? [[0, 62], [118, 180]] : [[-6, 186]];
  return (
    <>
      <circle cx={cx} cy={cy} r={304} fill="#fffdf5" stroke={INK} strokeWidth={2} strokeOpacity={0.3} />
      <circle cx={cx} cy={cy} r={196} fill={SEAT} stroke={INK} strokeWidth={2} strokeOpacity={0.3} />
      <circle cx={cx} cy={cy} r={142} fill={FIELD} stroke={INK} strokeWidth={2} strokeOpacity={0.3} />
      {hall.map(([a, b]) => band(a, b, 232, 304, HALL))}
      {t(0, -8, 'グラウンド', 'Field', { s: 22, w: 900, c: INK })}{t(0, 18, '（公演の日はアリーナ席）', '(floor seats at concerts)', { s: 12 })}
      {t(0, -166, '外野', 'Outfield')}{t(0, 170, 'バックネット裏', 'Home plate')}{t(-168, 0, '3塁側', '3B side')}{t(168, 0, '1塁側', '1B side')}
      {level === 1 && <>{[['1〜13', 26], ['14〜16', 41], ['17〜19', 56], ['20〜22', 73], ['23〜24', 86], ['25〜26', 99], ['27〜29', 112], ['30〜32', 126], ['33〜35', 141], ['36〜48', 156]].map(([n, d]) => aisle(n as string, d as number))}{(() => { const [x, y] = at(48, 268); return t(x, y, '授乳室', 'Nursing', { s: 12, w: 900 }); })()}{note('1階（小さい数字＝通路の番号）', '1F (small numbers = aisles)')}</>}
      {level === 2 && <>{gate(20, 14)}{gate(21, 53)}{gate(22, 90)}{gate(23, 129)}{gate(24, 168)}{[['1', -9], ['7', 14], ['13', 36], ['19', 58], ['24', 83], ['25', 97], ['30', 122], ['36', 144], ['42', 167], ['48', 189]].map(([n, d]) => aisle(n as string, d as number))}{note('黒い札＝ゲート・小さい数字＝通路の番号', 'Black = gates, small numbers = aisles')}</>}
      {level === 98 && <>{gate(11, 194)}{gate(25, 290)}{[['49', 204], ['50', 219], ['51', 234], ['52', 244], ['53', 253], ['54', 287], ['55', 296], ['56', 308], ['57', 321], ['58', 336]].map(([n, d]) => aisle(n as string, d as number))}{note('外野席の通路', 'Outfield concourse')}</>}
      {level === 3 && <>{gate(33, 131)}{gate(30, 49)}</>}
      {level === 4 && <>{gate(41, 137)}{gate(40, 44)}{[['1', 0], ['4', 41], ['7', 82], ['8', 98], ['11', 139], ['14', 180]].map(([n, d]) => aisle(n as string, d as number))}</>}
    </>
  );
}

/** ぴあアリーナMM：右が舞台・下がみなとみらい大通りの側。L・C・Rは客席の扉 */
export function PiaArena({ ja, level }: P) {
  const { t, poly } = kit('pia', level, ja);
  const doors = (g: [string, number, number][]) => g.map(([n, x, y]) => t(x, y, n, n, { s: 12 }));
  const big = { s: 22, w: 900, c: INK }, gate = { s: 15, w: 900, c: INK };
  const shell = poly([[92, 30], [986, 30], [986, level === 1 ? 705 : 742], [42, 742]], HALL);
  if (level === 1) return <>{shell}
    {poly([[385, 140], [986, 140], [986, 632], [385, 632], [275, 520], [275, 250]], SEAT)}{t(640, 385, 'アリーナ', 'Arena', big)}{t(860, 385, '舞台側 →', 'Stage side →')}
    {doors([['L02', 468, 168], ['L01', 618, 168], ['C04', 305, 312], ['C05', 305, 462], ['R07', 468, 604], ['R08', 620, 604]])}
    {t(440, 752, 'Gate A', 'Gate A', gate)}{t(113, 765, 'Gate P', 'Gate P', gate)}{t(150, 545, '授乳室', 'Nursing', { s: 12 })}
  </>;
  const four = level === 4;
  return <>{shell}
    {poly([[353, 82], [820, 82], [820, 690], [353, 690], [220, 555], [220, 217]], SEAT)}{poly([[390, 150], [986, 150], [986, 620], [390, 620], [294, 525], [294, 247]], '#fff', { so: 0.35 })}
    {t(620, 385, 'アリーナ', 'Arena', big)}{t(860, 385, '舞台側 →', 'Stage side →')}
    {doors([['L10', 390, 98], ['L05', 613, 98], ['L01', 790, 98], ['L15', 262, 208], ['C16', 240, 252], ...(four ? [] : [['C23', 240, 520] as [string, number, number]]), ['R29', 390, 676], ['R34', 613, 676], ['R38', 790, 676]])}
    {level === 2 && <>{t(480, 768, 'Gate I', 'Gate I', gate)}{t(100, 600, 'Gate P', 'Gate P', gate)}</>}
  </>;
}

/** GLION ARENA KOBE：左が山側・右が海側。1階はバスケットのとき */
export function GlionArena({ ja, level }: P) {
  const { t, poly, box } = kit('glion', level, ja);
  const doors = (g: [string, number, number][]) => g.map(([n, x, y]) => t(x, y, n, n, { s: 14 }));
  const big = { s: 20, w: 900, c: INK }, side = { s: 13, c: SOFT };
  if (level === 1) return <>
    {poly([[240, 278], [335, 278], [335, 320], [567, 320], [567, 342], [598, 342], [598, 378], [567, 378], [520, 430], [366, 430], [290, 378], [290, 366], [240, 366]], HALL)}
    {box(335, 55, 567, 322, SEAT)}{t(450, 190, 'アリーナ', 'Arena', big)}{doors([['101', 357, 344], ['102', 545, 344]])}{t(450, 408, '入口 Infosys GATE', 'Infosys GATE', { s: 15, w: 900, c: INK })}{t(604, 360, '授乳室', 'Nursing', { s: 12, a: 'start' })}
    {t(180, 200, '← 山側', '← Mountain', side)}{t(715, 200, '海側 →', 'Sea →', side)}
  </>;
  if (level === 2) return <>
    {poly([[166, 55], [733, 55], [733, 104], [811, 104], [811, 230], [775, 230], [775, 430], [92, 430], [92, 398], [127, 398], [127, 104], [166, 104]], HALL)}
    {poly([[311, 55], [586, 55], [586, 323], [543, 367], [357, 367], [311, 323]], SEAT)}{t(448, 200, 'アリーナ', 'Arena', big)}
    {doors([['201', 285, 112], ['202', 285, 194], ['203', 285, 274], ['204', 288, 354], ['205', 387, 388], ['206', 506, 388], ['207', 614, 366], ['208', 616, 268], ['209', 616, 188], ['210', 616, 109]])}
    {t(180, 262, 'micware GATE', 'micware GATE', { s: 13, w: 900, c: INK })}{t(712, 262, 'TOTTEI PARK GATE', 'TOTTEI PARK GATE', { s: 12, w: 900, c: INK })}{t(552, 388, '授乳室', 'Nursing', { s: 11, a: 'start' })}{t(135, 415, '← 山側', '← Mountain', { ...side, a: 'start' })}{t(765, 415, '海側 →', 'Sea →', { ...side, a: 'end' })}
  </>;
  return <>
    {poly([[127, 55], [786, 55], [786, 90], [836, 90], [836, 310], [786, 310], [786, 471], [127, 471], [127, 310], [78, 310], [78, 90], [127, 90]], HALL)}
    {poly([[302, 55], [592, 55], [592, 119], [637, 119], [637, 395], [604, 427], [290, 427], [257, 395], [257, 119], [302, 119]], SEAT)}{t(447, 260, 'アリーナ', 'Arena', big)}
    {doors([['501', 228, 132], ['502', 228, 195], ['503', 228, 258], ['504', 228, 321], ['505', 228, 385], ['507', 258, 450], ['514', 667, 132], ['513', 667, 195], ['512', 667, 258], ['511', 667, 321], ['510', 667, 385], ['508', 636, 450]])}
    {t(180, 70, '授乳室', 'Nursing', { s: 12 })}{t(715, 70, '授乳室', 'Nursing', { s: 12 })}{t(140, 455, '← 山側', '← Mountain', { ...side, a: 'start' })}{t(775, 455, '海側 →', 'Sea →', { ...side, a: 'end' })}
  </>;
}

/** Aichi Sky Expo：上が搬入口の側・下がメインエントランス */
export function SkyExpo({ ja, level }: P) {
  const { t, box } = kit('skyexpo', level, ja), g = { s: 20, w: 900, c: INK };
  return <>
    {box(108, 218, 1145, 658, '#fffdf5')}{box(178, 658, 665, 1006, '#fffdf5')}
    {(['B', 'C', 'D', 'E', 'F'] as const).map((n, i) => { const x = 108 + i * 207.4; return <g key={n}>{box(x, 262, x + 207.4, 601, HALL)}{t(x + 104, 420, `展示ホール${n}`, `Hall ${n}`, { s: 17, w: 900, c: INK })}</g>; })}
    {box(178, 732, 435, 1006, HALL)}{t(306, 870, '展示ホールA', 'Hall A', g)}
    {box(519, 690, 665, 801, '#fff')}{t(592, 742, 'フードコート', 'Food court')}{box(519, 824, 665, 1006, '#fff')}{t(604, 895, '授乳室', 'Nursing', { s: 12 })}{t(592, 920, '会議室', 'Conference')}
    {t(330, 641, '通路', 'Corridor', { s: 12, c: PALE })}{t(490, 1035, '▲ メインエントランス', '▲ Main entrance', { s: 15, w: 900, c: INK })}{t(626, 206, '（搬入口の側）', '(loading side)', { s: 12, c: PALE })}
    {t(740, 690, '▲ 出入口', '▲ Entrance', { s: 12 })}{t(890, 690, '▲ 出入口', '▲ Entrance', { s: 12 })}{t(1000, 690, '▲ 出入口', '▲ Entrance', { s: 12 })}
  </>;
}

/** 東京ガーデンシアター：上がステージ */
export function GardenTheater({ ja, level }: P) {
  const { t, poly, box } = kit('gardent', level, ja), g = { s: 18, w: 900, c: INK };
  const change = (x: number, y: number) => t(x, y, '公演によって、男女の分け方が変わることがあります（公式）', 'Men / women split may change by show (official)', { s: 12, c: PALE });
  if (level === 2) return <>
    {poly([[590, 190], [1545, 190], [1545, 925], [632, 922]], HALL)}{poly([[830, 360], [1262, 360], [1262, 640], [1100, 725], [990, 725], [830, 640]], SEAT)}{box(830, 235, 1262, 360, '#fff')}
    {t(1046, 300, 'ステージ', 'Stage', g)}{t(1046, 530, 'アリーナ席', 'Arena seats', g)}{t(1030, 825, 'ホワイエ', 'Foyer', { s: 14 })}{t(1385, 935 - 60, 'アリーナゲート', 'Arena Gate', { s: 13, w: 900, c: INK })}{t(700, 826, '売店', 'Shop', { s: 12 })}{change(1040, 970)}
  </>;
  if (level === 3) return <>
    {poly([[500, 170], [1450, 170], [1450, 920], [555, 955]], HALL)}{box(1508, 425, 1572, 582, '#fff')}
    {poly([[786, 190], [1186, 190], [1186, 440], [1296, 470], [1296, 740], [1150, 880], [820, 880], [686, 740], [686, 470], [786, 440]], SEAT)}{poly([[786, 190], [1186, 190], [1186, 430], [1150, 600], [1090, 690], [880, 690], [820, 600], [786, 430]], '#fff', { so: 0.4 })}
    {t(986, 260, 'ステージ側', 'Stage side', g)}{t(986, 790, 'バルコニー1', 'Balcony 1', g)}{t(1375, 480, 'バルコニーゲート', 'Balcony Gate', { s: 12, w: 900, c: INK })}{t(1380, 720, 'ホワイエ', 'Foyer', { s: 13 })}{t(682, 602, '授乳室', 'Nursing', { s: 11, a: 'end' })}{t(1540, 612, 'ロッカー（モール側）', 'Lockers (mall side)', { s: 11, c: PALE })}{change(1000, 985)}
  </>;
  const five = level === 5, c = five ? 1040 : 1046;
  return <>
    {poly(five ? [[528, 160], [1590, 160], [1560, 860], [582, 955]] : [[506, 160], [1642, 160], [1690, 950], [440, 920]], HALL)}
    {poly([[c - 246, 185], [c + 246, 185], [c + 246, 310], [c + 330, 350], [c + 330, 690], [c + 170, 880], [c - 170, 880], [c - 330, 690], [c - 330, 350], [c - 246, 310]], SEAT)}{poly([[c - 246, 185], [c + 246, 185], [c + 246, 560], [c + 140, 700], [c - 140, 700], [c - 246, 560]], '#fff', { so: 0.4 })}
    {t(c, 260, 'ステージ側', 'Stage side', g)}{t(c, 795, five ? 'バルコニー3' : 'バルコニー2', five ? 'Balcony 3' : 'Balcony 2', g)}{change(1040, 985)}
  </>;
}

/** 花園ラグビー場 第1グラウンド：上が北・下が入口 */
export function Hanazono({ ja, level }: P) {
  const { t, poly, box } = kit('hanazono', level, ja), g = { s: 15, w: 900, c: INK };
  const field = <>{box(440, 840, 632, 1133, FIELD, 14)}{t(536, 985, 'グラウンド', 'Pitch', { s: 22, w: 900, c: INK })}</>;
  if (level === 1) return <>
    {poly([[372, 840], [664, 840], [664, 1112], [690, 1130], [676, 1175], [640, 1206], [432, 1206], [394, 1184], [372, 1130]], HALL)}{poly([[444, 804], [634, 804], [622, 834], [456, 834]], HALL)}{field}
    {t(405, 990, '西スタンド', 'West Stand', { s: 13 })}{t(648, 985, '東', 'East', g)}{t(536, 1160, '南スタンドの下', 'Under South Stand', g)}{t(536, 1228, '▲ 入口', '▲ Entrance', g)}
  </>;
  if (level === 2) return <>
    {field}{poly([[444, 790], [634, 790], [622, 836], [456, 836]], HALL)}{poly([[450, 816], [628, 816], [622, 836], [456, 836]], SEAT)}{t(536, 831, 'North 1　 2　 3　 4', 'North 1  2  3  4', { s: 12 })}{t(575, 808, '授乳室', 'Nursing', { s: 11 })}
    {box(372, 840, 438, 1112, HALL, 2)}{box(424, 840, 438, 1112, SEAT, 2)}{box(634, 848, 686, 1112, SEAT, 2)}{t(660, 985, '東スタンド', 'East Stand', { s: 13 })}{t(398, 860, '西スタンド', 'West Stand', { s: 12 })}
    {poly([[400, 1137], [690, 1137], [676, 1178], [640, 1210], [432, 1210], [394, 1170]], HALL)}{poly([[440, 1137], [690, 1137], [676, 1172], [640, 1188], [460, 1188]], SEAT)}{t(540, 1168, '南スタンド', 'South Stand', g)}
  </>;
  return <>
    {field}{poly([[384, 845], [438, 845], [438, 1112], [364, 1112], [364, 1014], [352, 974], [364, 972], [364, 892], [384, 892]], HALL)}{box(424, 845, 438, 1112, SEAT, 2)}{t(394, 1098, '西スタンド', 'West Stand', { s: 11 })}
    {box(464, 1160, 610, 1200, SEAT, 2)}{t(537, 1183, '南スタンド（トイレは1階）', 'South Stand (toilets on 1F)', { s: 13 })}
  </>;
}

/** IGアリーナ：上がサブアリーナ・右上が名城公園駅の側 */
export function IgArena({ ja, level }: P) {
  const { t, poly } = kit('igarena', level, ja);
  const nums = (g: [string, number, number][]) => g.map(([n, x, y]) => t(x, y, n, n, { s: 12 }));
  const big = { s: 22, w: 900, c: INK }, gate = { s: 14, w: 900, c: INK };
  const sub = (dx: number) => poly([[270 + dx, 38], [340 + dx, 22], [415 + dx, 18], [490 + dx, 22], [565 + dx, 38], [600 + dx, 110], [600 + dx, 190], [565 + dx, 232], [270 + dx, 232], [234 + dx, 190], [234 + dx, 110]], '#fff');
  if (level === 1) return <>
    {sub(0)}{t(417, 130, 'サブアリーナ', 'Sub arena', { s: 15 })}
    {poly([[73, 273], [250, 240], [610, 213], [925, 397], [925, 615], [808, 785], [600, 830], [415, 843], [240, 832], [73, 803], [15, 660], [2, 540], [15, 400]], HALL)}
    {poly([[215, 372], [215, 410], [495, 410], [512, 385], [545, 410], [568, 440], [568, 640], [512, 695], [495, 663], [215, 668], [215, 708], [160, 688], [100, 602], [100, 473], [130, 418], [160, 390]], SEAT)}
    {t(330, 540, 'メインアリーナ', 'Main arena', big)}{t(745, 205, 'GATE H', 'GATE H', gate)}{t(840, 270, 'GATE G', 'GATE G', gate)}{t(850, 335, 'GATE F', 'GATE F', gate)}{t(600, 480, 'C', 'C', { s: 12 })}{t(600, 540, 'B', 'B', { s: 12 })}{t(600, 605, 'A', 'A', { s: 12 })}
  </>;
  if (level === 2) return <>
    {poly([[80, 245], [270, 222], [575, 235], [660, 270], [725, 405], [738, 510], [725, 610], [655, 755], [570, 795], [410, 803], [80, 775], [20, 640], [5, 510], [20, 380]], HALL)}
    {poly([[195, 345], [500, 345], [555, 380], [575, 510], [555, 640], [500, 672], [195, 672], [105, 590], [105, 430]], SEAT)}{poly([[215, 395], [470, 395], [520, 435], [520, 580], [470, 622], [215, 622], [128, 580], [128, 440]], '#fff', { so: 0.35 })}
    {t(325, 510, 'メインアリーナ', 'Main arena', big)}{nums([['225', 219, 368], ['224', 267, 368], ['222', 364, 368], ['220', 456, 368], ['219', 500, 385], ['215', 548, 510], ['211', 500, 634], ['210', 456, 650], ['208', 364, 650], ['206', 267, 650], ['205', 219, 650]])}
    {t(640, 510, 'dカードラウンジ', 'd CARD Lounge', { s: 12 })}{t(775, 290, 'GATE C', 'GATE C', gate)}{t(790, 510, 'GATE B', 'GATE B', gate)}{t(775, 730, 'GATE A', 'GATE A', gate)}{t(60, 510, 'デッキ', 'Deck', { s: 12 })}{t(800, 330, '（駅の側）', '(Station side)', { s: 12 })}
  </>;
  return <>
    {poly([[135, 85], [275, 65], [530, 65], [727, 85], [790, 180], [845, 330], [860, 450], [845, 610], [780, 750], [727, 815], [530, 838], [275, 838], [135, 818], [35, 660], [2, 450], [35, 230]], HALL)}
    {poly([[165, 165], [520, 165], [640, 235], [722, 350], [722, 555], [640, 665], [520, 737], [165, 737], [55, 590], [55, 310]], SEAT)}{poly([[145, 212], [515, 212], [615, 280], [677, 370], [677, 530], [615, 625], [515, 690], [145, 690], [60, 570], [60, 330]], '#fff', { so: 0.35 })}
    {t(370, 450, 'メインアリーナ', 'Main arena', big)}{nums([['425', 245, 190], ['423', 382, 190], ['421', 505, 190], ['419', 575, 222], ['416', 650, 292], ['414', 700, 420], ['413', 700, 485], ['411', 650, 612], ['408', 575, 684], ['406', 505, 716], ['404', 382, 716], ['402', 245, 716]])}
  </>;
}

/** 両国国技館：下が正面入口。真ん中が土俵で、上が向正面・左が東・右が西 */
export function Kokugikan({ ja, level }: P) {
  const { t, X, Y, poly, box } = kit('kokugikan', level, ja);
  const ox = level === 1 ? 458 : 1364, oy = level === 1 ? 455 : 498;
  const oct = (rx: number, ry: number, c: number, fill: string) => poly([[ox - rx + c, oy - ry], [ox + rx - c, oy - ry], [ox + rx, oy - ry + c], [ox + rx, oy + ry - c], [ox + rx - c, oy + ry], [ox - rx + c, oy + ry], [ox - rx, oy + ry - c], [ox - rx, oy - ry + c]], fill);
  const area = { s: 19, w: 900, c: INK };
  const ring = <><rect x={X(ox) - 28} y={Y(oy) - 28} width={56} height={56} fill="#f6e7c1" stroke={INK} strokeWidth={2} /><circle cx={X(ox)} cy={Y(oy)} r={20} fill="none" stroke={INK} strokeWidth={2} />{t(ox, oy + 48, '土俵', 'Ring', { s: 13 })}</>;
  const seats = (dx: number, dy: number, up = 0) => <>{t(ox, oy - dy, '向正面', 'Mukō-jōmen', area)}{t(ox, oy + dy, '正面', 'Shōmen', area)}{t(ox - dx, oy - up, '東', 'East', area)}{t(ox + dx, oy - up, '西', 'West', area)}</>;
  const doors = (g: [string, string, number, number][]) => g.map(([a, b, x, y]) => t(x, y, a, b, { s: 12 }));
  if (level === 1) return <>
    {box(162, 800, 670, 1062, HALL)}{oct(400, 375, 150, HALL)}{oct(322, 322, 150, SEAT)}{ring}{seats(170, 170)}
    {doors([['向2', 'M2', 458, 112], ['東2', 'E2', 98, 455], ['西2', 'W2', 818, 455], ['正3', 'S3', 370, 800], ['正2', 'S2', 558, 800]])}
    {t(258, 920, '相撲案内所', 'Sumo tea houses', { s: 14 })}{t(440, 960, 'エントランスホール', 'Entrance hall', { s: 14 })}{t(465, 1085, '▲ 正面入口', '▲ Main entrance', { s: 16, w: 900, c: INK })}
  </>;
  return <>
    {oct(395, 370, 140, HALL)}{oct(312, 305, 130, SEAT)}{oct(148, 140, 40, '#fff')}{ring}{seats(225, 220, 60)}
    {doors([['向1', 'M1', 1160, 146], ['向3', 'M3', 1290, 146], ['向4', 'M4', 1440, 146], ['向6', 'M6', 1570, 146], ['東6', 'E6', 1003, 303], ['東4', 'E4', 1003, 450], ['東3', 'E3', 1003, 566], ['東1', 'E1', 1003, 720], ['西1', 'W1', 1725, 303], ['西3', 'W3', 1725, 450], ['西4', 'W4', 1725, 566], ['西6', 'W6', 1725, 712], ['正6', 'S6', 1200, 850], ['正4', 'S4', 1290, 850], ['正3', 'S3', 1435, 850], ['正1', 'S1', 1528, 850]])}
    {box(1080, 905, 1660, 985, HALL)}{t(1370, 948, 'ロビー（正面の側）', 'Lobby (Shōmen side)', { s: 14 })}
  </>;
}

type Jump = { ja: string; en: string; at: [number, number, number, number]; level?: number };
/** 行きたい所へ寄るボタン（場所は館内図の点） */
export const ARENA_JUMPS: Record<string, Jump[]> = {
  skyexpo: [{ ja: 'ホールB・C', en: 'Halls B-C', at: [20, 60, 400, 440] }, { ja: 'ホールD〜F', en: 'Halls D-F', at: [370, 60, 910, 440] }, { ja: 'ホールA・会議室', en: 'Hall A / Conference', at: [90, 400, 520, 700] }],
  gardent: [{ ja: '2階', en: '2F', at: [560, 280, 900, 600], level: 2 }, { ja: '3階', en: '3F', at: [60, 200, 400, 500], level: 3 }, { ja: '4階 左', en: '4F left', at: [30, 130, 370, 420], level: 4 }, { ja: '4階 右', en: '4F right', at: [580, 130, 920, 420], level: 4 }],
  hanazono: [{ ja: '南（入口側）', en: 'South', at: [180, 560, 750, 750], level: 1 }, { ja: '北', en: 'North', at: [280, 20, 720, 220], level: 1 }, { ja: '東', en: 'East', at: [480, 130, 800, 620], level: 1 }, { ja: '西 2階', en: 'West 2F', at: [120, 180, 450, 580], level: 2 }],
  vantelin: [{ ja: '外野側', en: 'Outfield', at: [165, 90, 765, 380] }, { ja: 'ネット裏側', en: 'Home side', at: [165, 460, 765, 760] }, { ja: '3塁側', en: '3B side', at: [120, 180, 440, 680] }, { ja: '1塁側', en: '1B side', at: [490, 180, 810, 680] }],
  yokoari: [{ ja: '北・東', en: 'North / East', at: [130, 60, 800, 330], level: 2 }, { ja: '西・南', en: 'West / South', at: [130, 480, 800, 760], level: 2 }, { ja: '1階', en: '1F', at: [120, 380, 810, 760], level: 1 }],
  karena: [{ ja: '左側', en: 'Left', at: [70, 130, 480, 620] }, { ja: '右側', en: 'Right', at: [450, 130, 860, 620] }],
  osakajo: [{ ja: '入口4・5', en: 'Ent. 4–5', at: [130, 60, 560, 400], level: 1 }, { ja: '入口2・3', en: 'Ent. 2–3', at: [540, 190, 880, 560], level: 1 }, { ja: '入口1', en: 'Ent. 1', at: [330, 420, 760, 660], level: 1 }, { ja: '入口5・6', en: 'Ent. 5–6', at: [60, 170, 400, 520], level: 1 }],
  escon: [{ ja: '3塁側', en: '3B side', at: [110, 200, 440, 850] }, { ja: '1塁側', en: '1B side', at: [500, 200, 830, 850] }, { ja: '外野', en: 'Outfield', at: [150, 30, 800, 300] }, { ja: 'ネット裏', en: 'Home side', at: [190, 560, 760, 860] }],
  bigsight: [{ ja: '東', en: 'East', at: [10, 380, 520, 660], level: 1 }, { ja: '会議棟', en: 'Tower', at: [590, 430, 950, 720], level: 1 }, { ja: '西', en: 'West', at: [650, 240, 910, 430], level: 1 }, { ja: '南', en: 'South', at: [760, 5, 960, 250], level: 1 }],
  ariake: [{ ja: '入口・10番', en: 'Entrance', at: [60, 130, 420, 710], level: 2 }, { ja: '4・7番', en: 'Gates 4/7', at: [520, 130, 880, 710], level: 2 }, { ja: '3階 13〜16番', en: '3F G13–16', at: [560, 170, 900, 680], level: 3 }, { ja: '3階 21〜25番', en: '3F G21–25', at: [60, 170, 400, 680], level: 3 }],
  portmesse: [{ ja: '第1展示館', en: 'Hall 1', at: [90, 520, 840, 990], level: 1 }, { ja: '第2展示館', en: 'Hall 2', at: [540, 310, 850, 520], level: 1 }, { ja: '第3展示館', en: 'Hall 3', at: [90, 0, 330, 440], level: 1 }, { ja: '第1 2階', en: 'Hall 1 2F', at: [90, 520, 840, 990], level: 2 }],
  kitamesse: [{ ja: '入口', en: 'Entrance', at: [130, 50, 640, 290], level: 1 }, { ja: 'A展示場', en: 'Hall A', at: [90, 130, 830, 370], level: 1 }, { ja: 'B展示場', en: 'Hall B', at: [90, 350, 830, 590], level: 1 }, { ja: 'C展示場', en: 'Hall C', at: [90, 570, 830, 860], level: 1 }],
  marinemesse: [{ ja: '1階 左', en: '1F left', at: [110, 360, 420, 680], level: 1 }, { ja: '1階 右', en: '1F right', at: [560, 360, 880, 860], level: 1 }, { ja: '海のモール', en: 'Oceans Mall', at: [110, 160, 440, 730], level: 2 }, { ja: '山のモール', en: 'Mountain Mall', at: [520, 40, 840, 730], level: 2 }],
  ajinomoto: [{ ja: 'バック', en: 'Back', at: [230, 60, 720, 330] }, { ja: 'メイン', en: 'Main', at: [200, 520, 740, 770] }, { ja: '北', en: 'North', at: [40, 170, 340, 640] }, { ja: '南', en: 'South', at: [590, 170, 890, 640] }],
  koshien: [{ ja: 'レフト側', en: 'Left field', at: [40, 20, 470, 330], level: 3 }, { ja: 'ライト側', en: 'Right field', at: [460, 20, 890, 330], level: 3 }, { ja: '3塁側', en: '3B side', at: [40, 310, 470, 780], level: 3 }, { ja: '1塁側', en: '1B side', at: [460, 310, 890, 780], level: 3 }],
  hamasta: [{ ja: '3塁側', en: '3B side', at: [140, 300, 470, 700], level: 2 }, { ja: '1塁側', en: '1B side', at: [430, 300, 760, 700], level: 2 }, { ja: 'ウィング席', en: 'Wing seats', at: [10, 60, 920, 520], level: 3 }, { ja: '外野', en: 'Outfield', at: [130, 60, 770, 330], level: 1 }],
  paypay: [{ ja: '1塁側', en: '1B side', at: [290, 40, 860, 370], level: 3 }, { ja: 'ネット裏', en: 'Home side', at: [560, 300, 920, 790], level: 3 }, { ja: '3塁側', en: '3B side', at: [90, 530, 680, 870], level: 3 }, { ja: '外野', en: 'Outfield', at: [10, 40, 420, 580], level: 3 }],
  toyota: [{ ja: '3階 左側', en: '3F left', at: [90, 220, 470, 640], level: 3 }, { ja: '3階 右側', en: '3F right', at: [460, 220, 840, 640], level: 3 }, { ja: '4階 上側', en: '4F top', at: [90, 40, 840, 380], level: 4 }, { ja: '4階 下側', en: '4F bottom', at: [90, 460, 840, 700], level: 4 }],
  pia: [{ ja: '1階 L側', en: '1F L side', at: [250, 40, 700, 300], level: 1 }, { ja: 'Gate P', en: 'Gate P', at: [30, 480, 420, 800], level: 1 }, { ja: '2階 舞台側', en: '2F stage side', at: [560, 40, 920, 780], level: 2 }, { ja: '2階 L15', en: '2F L15', at: [30, 40, 400, 330], level: 2 }],
  glion: [{ ja: '1階', en: '1F', at: [180, 330, 700, 580], level: 1 }, { ja: '2階 山側', en: '2F mountain', at: [90, 80, 470, 480], level: 2 }, { ja: '2階 海側', en: '2F sea', at: [470, 80, 880, 480], level: 2 }, { ja: '5階 山側', en: '5F mountain', at: [40, 60, 420, 520], level: 5 }, { ja: '5階 海側', en: '5F sea', at: [510, 60, 910, 520], level: 5 }],
  igarena: [{ ja: '1階 通路', en: '1F corridor', at: [480, 200, 800, 700], level: 1 }, { ja: '2階 上側', en: '2F upper', at: [130, 260, 640, 480], level: 2 }, { ja: '2階 下側', en: '2F lower', at: [130, 640, 640, 850], level: 2 }, { ja: '4階', en: '4F', at: [30, 60, 900, 860], level: 4 }],
  tdome: [{ ja: '3塁側', en: '3B side', at: [90, 300, 500, 780], level: 2 }, { ja: '1塁側', en: '1B side', at: [430, 300, 840, 780], level: 2 }, { ja: '外野 左', en: 'Outfield L', at: [90, 50, 500, 400], level: 98 }, { ja: '外野 右', en: 'Outfield R', at: [430, 50, 840, 400], level: 98 }],
  kokugikan: [{ ja: '1階 向正面', en: '1F Mukō', at: [90, 40, 840, 260], level: 1 }, { ja: '1階 正面', en: '1F Shōmen', at: [90, 540, 840, 760], level: 1 }, { ja: '入口ホール', en: 'Entrance', at: [180, 680, 700, 950], level: 1 }, { ja: '2階 東', en: '2F East', at: [90, 60, 420, 720], level: 2 }, { ja: '2階 西', en: '2F West', at: [510, 60, 840, 720], level: 2 }],
  budokan: [{ ja: '1階 北東', en: '1F NE', at: [500, 60, 900, 370], level: 1 }, { ja: '1階 南側', en: '1F south', at: [130, 360, 800, 720], level: 1 }, { ja: '2階 西・南', en: '2F W / S', at: [60, 220, 520, 720], level: 2 }, { ja: '2階 東・南', en: '2F E / S', at: [410, 220, 880, 720], level: 2 }],
  ssa: [{ ja: 'A・B側', en: 'Gates A/B', at: [350, 10, 890, 740], level: 2 }, { ja: '西側', en: 'West', at: [10, 100, 350, 640], level: 2 }, { ja: 'S1・S2側', en: 'Gates S1/S2', at: [520, 100, 910, 700], level: 1 }, { ja: 'Nゲート', en: 'Gate N', at: [30, 200, 360, 620], level: 4 }],
};
