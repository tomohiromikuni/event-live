import type { ReactNode } from 'react';
import { ARENA } from '@/lib/venueFloorArenas';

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

type Jump = { ja: string; en: string; at: [number, number, number, number]; level?: number };
/** 行きたい所へ寄るボタン（場所は館内図の点） */
export const ARENA_JUMPS: Record<string, Jump[]> = {
  vantelin: [{ ja: '外野側', en: 'Outfield', at: [165, 90, 765, 380] }, { ja: 'ネット裏側', en: 'Home side', at: [165, 460, 765, 760] }, { ja: '3塁側', en: '3B side', at: [120, 180, 440, 680] }, { ja: '1塁側', en: '1B side', at: [490, 180, 810, 680] }],
  yokoari: [{ ja: '北・東', en: 'North / East', at: [130, 60, 800, 330], level: 2 }, { ja: '西・南', en: 'West / South', at: [130, 480, 800, 760], level: 2 }, { ja: '1階', en: '1F', at: [120, 380, 810, 760], level: 1 }],
  karena: [{ ja: '左側', en: 'Left', at: [70, 130, 480, 620] }, { ja: '右側', en: 'Right', at: [450, 130, 860, 620] }],
  osakajo: [{ ja: '入口4・5', en: 'Ent. 4–5', at: [130, 60, 560, 400], level: 1 }, { ja: '入口2・3', en: 'Ent. 2–3', at: [540, 190, 880, 560], level: 1 }, { ja: '入口1', en: 'Ent. 1', at: [330, 420, 760, 660], level: 1 }, { ja: '入口5・6', en: 'Ent. 5–6', at: [60, 170, 400, 520], level: 1 }],
  escon: [{ ja: '3塁側', en: '3B side', at: [110, 200, 440, 850] }, { ja: '1塁側', en: '1B side', at: [500, 200, 830, 850] }, { ja: '外野', en: 'Outfield', at: [150, 30, 800, 300] }, { ja: 'ネット裏', en: 'Home side', at: [190, 560, 760, 860] }],
  ajinomoto: [{ ja: 'バック', en: 'Back', at: [230, 60, 720, 330] }, { ja: 'メイン', en: 'Main', at: [200, 520, 740, 770] }, { ja: '北', en: 'North', at: [40, 170, 340, 640] }, { ja: '南', en: 'South', at: [590, 170, 890, 640] }],
};
