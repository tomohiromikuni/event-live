import { iconHtml } from './icons';
import type { Q } from './db';
import type { Lang } from './i18n';
import { todayJST } from './dates';
import { INTEX } from './venueFloorIntex';
import { SAPPORO } from './venueFloorSapporo';
import { NISSAN } from './venueFloorNissan';
import { ARENAS } from './venueFloorArenas';
import { KOKURITSU } from './venueFloorKokuritsu';

/**
 * 大きな会場の館内トイレ（運営者の依頼 2026-12-26：会場をタップすると館内図が開く。まず幕張メッセ）。
 * - 公式の図はコピーも、なぞって描くこともしない。使うのは「どこに・何階に・個室がいくつ」という事実だけで、図は縦長の四角と丸で描き直す（components/VenueFloor.tsx）
 * - 出典のページへのリンクを必ず出す。公式の図に無いもの（各ホールの中のトイレ）は書き足さない
 * - 会場を増やすとき：FLOORS に1件足し、VenueFloor.tsx に図を足す。会場の公式サイトにトイレの場所が載っている所だけ
 */
export type FloorToilet = {
  /** spots.ext_id */
  ext: string;
  name: string; en: string;
  /** 館内図の中に書く短い名前（運営者の依頼 2026-12-26：トイレの名前付きで） */
  short: string; shortEn: string;
  /** 1〜＝階 / マイナス＝地下（-2＝地下2階） / 0＝屋外（どの階の図にも出す） */
  floor: number;
  /** 個室の数（公式サイトに書かれている共用部の5か所だけ） */
  f?: number; m?: number;
  /** 車いす対応・おむつ替え台（施設ガイドの印） */
  wc?: boolean; baby?: boolean;
  limited?: boolean;
  /** 館内図だけに出す（ホールの中など）。まわりの地図・一覧・件数には、いま投稿があるときの地図のピン以外は出さない（40か所で埋まるため） */
  inside?: boolean;
  lat: number; lng: number;
  /** 地図の上の位置が図からの目安か（屋外の2か所は地図データのトイレと同じ場所） */
  approx?: boolean;
  /** オストメイト対応 / おむつ替え台が女子トイレの中だけ */
  os?: boolean; babyW?: boolean;
  /** 車いす用が男女どちらかのトイレの中だけのとき */
  wcSide?: 'f' | 'm';
  /** 館内図の中の位置（px）と、名前を書く向き（なし＝下） */
  x: number; y: number; side?: 'up' | 'left' | 'right';
};
export type Floor = { key: string; /** 会場名にこの言葉が入っているイベントに出す */ venue: string; /** 画面に出す名前（venue とちがうとき） */ title?: string; en: string; prefecture: string; src: string; guide: string; /** 公式サイトに図が無く、館内に掲示の案内図から数えた会場。その写真が載っているページ（管理画面の見くらべだけで使う） */ posted?: string; checked: string; w: number; h: number; levels: number[]; /** 最初に見せる階（書かなければ levels の先頭） */ first?: number; toilets: FloorToilet[] };

/**
 * 幕張メッセ：公式の施設ガイド（PDF）で、どの建物のどの辺り・何階にあるかを数えた（2026-12-26・全41か所）。
 * 位置は施設ガイドの縮尺（1＝約0.49m）から計算。会場の外形（地図データ）の南西の角に合わせ、屋外の2か所で地図データと12〜45mの差だった
 */
export const MK_K = 0.74;
export const MK = { x: (v: number) => (v - 175) * MK_K, y: (v: number) => (v - 183) * MK_K + 26 };
const mkGeo = (x: number, y: number) => {
  const t = (1390 - x) * 0.49, n = (y - 195) * 0.49;
  return { lat: Number((35.6482 + (-0.67 * t + 0.744 * n) / 111000).toFixed(6)), lng: Number((140.03149 + (0.744 * t + 0.67 * n) / 90200).toFixed(6)) };
};
type MkOpt = Partial<FloorToilet>;
/** gx, gy＝施設ガイドの上の場所（館内図でも同じ場所に出す） */
const mk = (key: string, floor: number, gx: number, gy: number, name: string, en: string, short: string, shortEn: string, o: MkOpt = {}): FloorToilet => {
  return { ext: `floor:makuhari:${key}`, floor, name, en, short, shortEn, ...mkGeo(gx, gy), approx: true, x: MK.x(gx), y: MK.y(gy), ...o };
};
/** ホール1〜8の左の辺（施設ガイドの上） */
export const MK_HALLS: [number, number][] = [[8, 320], [7, 446], [6, 597], [5, 723], [4, 849], [3, 1012], [2, 1138], [1, 1264]];
const IN = { inside: true } as const, B = { inside: true, baby: true } as const, WB = { ...B, wc: true } as const, ALL = { ...WB, os: true } as const;
const R = { side: 'right' } as const, L = { side: 'left' } as const;
const makuhari: FloorToilet[] = [
  ...MK_HALLS.flatMap(([n, x]) => [
    mk(`h${n}b`, 1, x + 63, 217, `展示ホール${n} 奥のトイレ`, `Hall ${n}, far end`, `ホール${n} 奥`, `Hall ${n} far`, { ...B, wc: [3, 4, 6, 7].includes(n) }),
    mk(`h${n}f`, 1, x + 63, 380, `展示ホール${n} モール側のトイレ`, `Hall ${n}, mall side`, `ホール${n} モール側`, `Hall ${n} mall`, { ...ALL, side: 'up' }),
  ]),
  mk('h9ls', 1, 962, 889, '展示ホール9 通路側（南）のトイレ', 'Hall 9, esplanade side (south)', 'ホール9\n通路側・南', 'Hall 9\nesplanade S', { ...WB, babyW: true, ...R }),
  mk('h9ln', 1, 968, 1036, '展示ホール9 通路側（北）のトイレ', 'Hall 9, esplanade side (north)', 'ホール9\n通路側・北', 'Hall 9\nesplanade N', { ...B, ...R }),
  mk('h9rs', 1, 1128, 847, '展示ホール9 奥（南）のトイレ', 'Hall 9, far end (south)', 'ホール9\n奥・南', 'Hall 9\nfar S', { ...ALL, babyW: true, ...R }),
  mk('h9rn', 1, 1128, 1034, '展示ホール9 奥（北）のトイレ', 'Hall 9, far end (north)', 'ホール9\n奥・北', 'Hall 9\nfar N', { ...B, babyW: true, ...R }),
  mk('h10l', 1, 968, 1150, '展示ホール10 通路側のトイレ', 'Hall 10, esplanade side', 'ホール10\n通路側', 'Hall 10\nesplanade', { ...B, ...R }),
  mk('h10r', 1, 1128, 1138, '展示ホール10 奥のトイレ', 'Hall 10, far end', 'ホール10\n奥', 'Hall 10\nfar', { ...ALL, ...R }),
  mk('h11l', 1, 968, 1249, '展示ホール11 通路側のトイレ', 'Hall 11, esplanade side', 'ホール11\n通路側', 'Hall 11\nesplanade', { ...B, ...R }),
  mk('h11r', 1, 1128, 1256, '展示ホール11 奥のトイレ', 'Hall 11, far end', 'ホール11\n奥', 'Hall 11\nfar', { ...ALL, ...R }),
  mk('e1s', 1, 1035, 490, '幕張イベントホール1階 海側のトイレ', 'Event Hall 1F, sea side', '海側', 'Sea side', { ...B, ...R }),
  mk('e1a', 1, 1013, 532, '幕張イベントホール1階 海側・アリーナ寄りのトイレ', 'Event Hall 1F, sea side near the arena', 'アリーナ寄り', 'By arena', { ...IN, ...L }),
  mk('e1w', 1, 876, 574, '幕張イベントホール1階 中央エントランス側のトイレ', 'Event Hall 1F, central entrance side', '入口側', 'Entrance', { ...ALL }),
  mk('e1n', 1, 1020, 637, '幕張イベントホール1階 道路側のトイレ', 'Event Hall 1F, road side', '道路側', 'Road side', { ...IN, ...R }),
  mk('c1a', 1, 552, 549, '国際会議場1階 会議室105側のトイレ', 'Conference Hall 1F, by room 105', '105側', 'By 105', { ...B, ...L }),
  mk('c1b', 1, 490, 650, '国際会議場1階 ラウンジ側のトイレ', 'Conference Hall 1F, by the lounge', 'ラウンジ側', 'By lounge', { ...ALL, babyW: true, ...L }),
  mk('hall1', 2, 1310, 448, '展示ホール1前のトイレ', 'Toilet by Hall 1', 'ホール1前', 'By Hall 1', { f: 8, m: 4, wc: true, os: true, baby: true, ...L }),
  mk('hall6', 2, 716, 468, '展示ホール6前のトイレ', 'Toilet by Hall 6', 'ホール6前', 'By Hall 6', { f: 7, m: 4, wc: true, os: true, baby: true, side: 'up' }),
  mk('hall10', 2, 934, 1211, '展示ホール10前のトイレ', 'Toilet by Hall 10', 'ホール10前', 'By Hall 10', { f: 5, m: 2, wc: true, os: true, baby: true, limited: true, ...L }),
  mk('e2s', 2, 952, 498, '幕張イベントホール2階 海側のトイレ', 'Event Hall 2F, sea side', '海側', 'Sea side', { ...B, ...R }),
  mk('e2w', 2, 899, 560, '幕張イベントホール2階 中央エントランス側のバリアフリートイレ', 'Event Hall 2F, barrier-free toilet (entrance side)', 'バリアフリー\n（入口側）', 'Barrier-free', { ...ALL, ...R }),
  mk('e2n', 2, 952, 657, '幕張イベントホール2階 道路側のトイレ', 'Event Hall 2F, road side', '道路側', 'Road side', { ...B, ...R }),
  mk('c2a', 2, 430, 590, '国際会議場2階 会議室201側のトイレ', 'Conference Hall 2F, by room 201', '201側', 'By 201', { ...ALL, babyW: true }),
  mk('c2b', 2, 490, 660, '国際会議場2階 コンベンションホール側のトイレ', 'Conference Hall 2F, by Convention Hall', 'コンベンション\nホール側', 'By Conv. Hall', { ...ALL, babyW: true, ...L }),
  mk('c3', 3, 415, 541, '国際会議場3階のトイレ', 'Conference Hall 3F', '3階', '3F', { ...ALL, babyW: true, ...R }),
  mk('conf', 0, 271, 713, '国際会議場前のトイレ（屋外）', 'Toilet by the Conference Hall (outdoor)', '会議場前\n（屋外）', 'Outdoor', { f: 3, m: 1, wc: true, lat: 35.646626, lng: 140.037824, approx: false }),
  mk('parking', 0, 1537, 412, '幕張メッセ駐車場のトイレ（屋外）', 'Toilet in the Messe parking lot (outdoor)', '駐車場\n（屋外）', 'Parking lot', { f: 30, m: 9, wc: true, lat: 35.64975, lng: 140.030877, approx: false }),
];

export const FLOORS: Floor[] = [{
  key: 'makuhari', venue: '幕張メッセ', en: 'Makuhari Messe', prefecture: '千葉県',
  src: 'https://www.m-messe.co.jp/facility/', guide: 'https://www.m-messe.co.jp/docs/facility/messe_facilityguide.pdf', checked: '2026-12-26',
  w: 1070, h: 880, levels: [1, 2, 3], toilets: makuhari,
}, INTEX, SAPPORO, NISSAN, KOKURITSU, ...ARENAS];

/** 図は会場ごとに1つだけ作って使い回す。公式の案内と見比べるのは年1回（運営者の判断 2026-12-26）＝前の確認から1年たった会場 */
export const floorsToCheck = (now = Date.now()) => FLOORS.filter((fl) => now - Date.parse(fl.checked) > 365 * 86400e3);

const TOILETS = new Map(FLOORS.flatMap((fl) => fl.toilets.map((x) => [x.ext, { ...x, fl }] as const)));
/** 館内図だけに出すトイレか（まわりの地図・一覧・件数には入れない） */
export const floorInside = (s: { source?: string; ext_id?: string }) => s.source === 'venue' && !!TOILETS.get(s.ext_id ?? '')?.inside;
/** 女性用だけ f・男性用だけ m・多目的／男女共用だけ u。どれでもなければ男女とも（会場の公式の案内から付けた名前で決まる・運営者の依頼 2026-12-27：印を分ける） */
export type FloorSex = 'f' | 'm' | 'u' | '';
export const floorSex = (x: { name: string }): FloorSex => (/女(?:子|性用?)トイレ/.test(x.name) ? 'f' : /男(?:子|性用?)トイレ/.test(x.name) ? 'm' : /多目的トイレ|男女共用|男女兼用|バリアフリートイレ/.test(x.name) ? 'u' : '');
/** 館内図の絞り込み：女性用＝女性用だけの所と男女ともある所（使える所を全部）。男性用も同じ。多目的はそれだけ */
export const floorFit = (sex: FloorSex, pick: FloorSex) => !pick || sex === pick || (pick !== 'u' && sex === '');
/** 印の丸の中の絵 */
export const floorIcon = (sex: FloorSex, size = 15) => iconHtml('category', sex ? `toilet_${sex}` : 'toilet', '', size);
export const floorToilet = (ext?: string | null) => (ext ? TOILETS.get(ext) : undefined);

/** スタジアム・ドーム・展示場など、形の決まった大きな会場か（「公式のガイドマップを教えてください」の枠を出さない・運営者の依頼 2026-12-26） */
export const isBigVenue = (name: string) => FLOORS.some((f) => name.includes(f.venue)) || /スタジアム|ドーム|アリーナ|競技場|球場|サーキット|メッセ|展示場|ビッグサイト|武道館|国技館|ピースウイング|Kanadevia Hall|ガーデンシアター|Sky Expo|クロコくんホール|ガイシホール|ワールド記念ホール/.test(name);

/** 階の書き方（B2F＝地下2階） */
export const floorLabel = (n: number, ja: boolean) => (n === 98 ? (ja ? '外野' : 'Outfield') : n === 99 ? (ja ? 'コンコース' : 'Concourse') : n < 0 ? `B${-n}F` : ja ? `${n}階` : `${n}F`);

const noteOf = (x: FloorToilet) => [x.floor === 98 ? '館内の外野' : x.floor === 99 ? '館内コンコース' : x.floor ? `館内${x.floor < 0 ? `B${-x.floor}` : x.floor}階` : '屋外', x.f ? `女性用 個室${x.f}` : '', x.m ? `男性用 個室${x.m}` : '', x.wc ? '車いす対応' : '', x.wcSide ? `車いす用は${x.wcSide === 'f' ? '女子' : '男子'}トイレ内` : '', x.os ? 'オストメイト対応' : '', x.baby ? (x.babyW ? '女子トイレ内におむつ替え台' : 'おむつ替え台') : '', x.limited ? '使えない日あり' : '', x.approx ? '位置は目安' : ''].filter(Boolean).join('・');

/**
 * 館内図をすぐ消す・もどす（運営者の依頼 2026-12-26：会場から止めてほしいと言われたらスマホから1回で消せるように）。
 * 消すと、その会場の館内のトイレ全部（屋外の分も）の source を 'venue_off' にする＝どのページにも出ず、投稿も受け付けない。
 * イベントのページと、これまでの投稿の記録は残る。ページはふつうの地図・まわりのトイレの一覧にもどる
 */
const OFF_KEY = 'floor_off';
export async function floorsOff(q: Q): Promise<Set<string>> {
  const [r] = await q<{ value: string }>('SELECT value FROM app_settings WHERE key = $1', [OFF_KEY]);
  return new Set((r?.value ?? '').split(',').filter(Boolean));
}
export async function setVenueFloor(q: Q, key: string, show: boolean): Promise<void> {
  if (!FLOORS.some((fl) => fl.key === key)) return;
  const off = await floorsOff(q);
  if (show) off.delete(key); else off.add(key);
  await q('INSERT INTO app_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = $2', [OFF_KEY, [...off].join(',')]);
  await q(`UPDATE events SET updated_at = $1 WHERE id IN (SELECT event_id FROM spots WHERE source IN ('venue', 'venue_off') AND ext_id LIKE $2)`, [Date.now(), `floor:${key}:%`]);
  await q('UPDATE spots SET source = $1 WHERE source = $2 AND ext_id LIKE $3', [show ? 'venue' : 'venue_off', show ? 'venue_off' : 'venue', `floor:${key}:%`]);
  if (show) await syncVenueFloors(q); // 消していた間に増えたイベントにも入れる
}

/**
 * その会場で開かれるイベント（これから・開催中・地図あり）に、館内のトイレを施設として入れる（0円・AIなし・何回呼んでも同じ）。
 * 会場がちがうと分かったイベントからは外す（来場者の投稿があるものは残す）
 */
export async function syncVenueFloors(q: Q): Promise<number> {
  let n = 0;
  const now = Date.now(), today = todayJST();
  const [cat] = await q<{ id: number }>("SELECT id FROM spot_categories WHERE slug = 'toilet'");
  if (!cat) return 0;
  const off = await floorsOff(q);
  for (const fl of FLOORS) {
    if (off.has(fl.key)) continue; // 管理画面で消してある会場
    const evs = await q<{ id: number }>(`SELECT id FROM events WHERE is_sample = 0 AND map_mode = 'geo' AND end_date >= $1 AND prefecture = $2 AND venue_name LIKE $3 AND venue_name !~ 'けやきひろば|TOIRO|東京ドーム(シティ|ホテル)'`, [today, fl.prefecture, `%${fl.venue}%`]);
    const at = Date.parse(`${fl.checked}T12:00:00+09:00`);
    for (const e of evs) {
      const have = new Map((await q<{ ext_id: string; name: string; note: string; lat: number; lng: number }>("SELECT ext_id, name, note, lat, lng FROM spots WHERE event_id = $1 AND source = 'venue'", [e.id])).map((s) => [s.ext_id, s]));
      let changed = 0;
      for (const [i, x] of fl.toilets.entries()) {
        const h = have.get(x.ext), note = noteOf(x);
        if (h && h.name === x.name && h.note === note && h.lat === x.lat && h.lng === x.lng) continue;
        if (h) await q("UPDATE spots SET name = $1, note = $2, lat = $3, lng = $4, src_url = $5, src_at = $6 WHERE event_id = $7 AND source = 'venue' AND ext_id = $8", [x.name, note, x.lat, x.lng, fl.posted ? '' : x.f ? fl.src : fl.guide, at, e.id, x.ext]);
        else await q(`INSERT INTO spots (event_id, category_id, name, note, lat, lng, sort, generic, source, ext_id, src_url, src_at)
          VALUES ($1, $2, $3, $4, $5, $6, $7, 0, 'venue', $8, $9, $10)`, [e.id, cat.id, x.name, note, x.lat, x.lng, 50 + i, x.ext, fl.posted ? '' : x.f ? fl.src : fl.guide, at]);
        changed++;
      }
      if (changed) { await q('UPDATE events SET updated_at = $1 WHERE id = $2', [now, e.id]); n += changed; }
    }
    // 図から外したトイレ（数え直したとき）も消す（来場者の投稿があるものは残す）
    n += (await q(`DELETE FROM spots s USING events e WHERE e.id = s.event_id AND s.source = 'venue' AND s.ext_id LIKE $1 AND e.end_date >= $2
      AND NOT (s.ext_id = ANY(string_to_array($3, chr(10)))) AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.spot_id = s.id) RETURNING s.id`, [`floor:${fl.key}:%`, today, fl.toilets.map((x) => x.ext).join("\n")])).length;
    await q(`DELETE FROM spots s USING events e WHERE e.id = s.event_id AND s.source = 'venue' AND s.ext_id LIKE $1 AND e.end_date >= $2
      AND NOT (e.prefecture = $3 AND e.venue_name LIKE $4 AND e.venue_name !~ 'けやきひろば|TOIRO|東京ドーム(シティ|ホテル)') AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.spot_id = s.id)`, [`floor:${fl.key}:%`, today, fl.prefecture, `%${fl.venue}%`]);
  }
  return n;
}

/** 画面の文字（日本語・英語・簡体字・繁体字・韓国語・ベトナム語） */
type W = Record<Lang, string>;
const w = (ja: string, en: string, zh: string, zht: string, ko: string, vi: string): W => ({ ja, en, zh, 'zh-tw': zht, ko, vi });
export const FT = {
  go: w('中へ ›', 'Inside ›', '馆内 ›', '館內 ›', '실내 ›', 'Bên trong ›'),
  into: w('会場内へ', 'Go inside', '进入馆内', '進入館內', '실내로', 'Vào trong'),
  inside: w('の中を見る', 'See inside', '查看馆内', '查看館內', '실내 보기', 'Xem bên trong'),
  sub: w('トイレ {n}か所・混み具合', '{n} toilets · how busy they are', '{n}处厕所・拥挤情况', '{n}處廁所・擁擠情況', '화장실 {n}곳 · 혼잡도', '{n} nhà vệ sinh · tình trạng đông'),
  title: w('の館内トイレ', ' toilets', ' 馆内厕所', ' 館內廁所', ' 실내 화장실', ' – nhà vệ sinh'),
  num: w('使っていないホール・階のトイレは使えません。当日は会場の案内に従ってください。', 'Toilets in halls or floors not in use are closed. Please follow the signs at the venue.', '未使用的展厅、楼层的厕所无法使用，请以现场指引为准。', '未使用的展廳、樓層的廁所無法使用，請以現場指引為準。', '사용하지 않는 홀·층의 화장실은 이용할 수 없습니다. 현장 안내를 따라 주세요.', 'Nhà vệ sinh ở hội trường/tầng không dùng sẽ đóng. Hãy theo chỉ dẫn tại chỗ.'),
  // 館内図の上の呼びかけ（黄色い帯・2行）と、投稿の無いトイレの「列は？」（運営者の判断 2026-12-29：ただのトイレマップに見えないように）
  share: w('トイレの列を、みんなで共有しよう！', 'Let’s share the toilet lines!', '一起分享厕所的排队情况吧！', '一起分享廁所的排隊情況吧！', '화장실 줄, 함께 공유해요!', 'Cùng chia sẻ tình trạng xếp hàng nhà vệ sinh!'),
  shareHow: w('使ったトイレを押して、混み具合を選ぶだけ', 'Tap the toilet you used and pick how busy it is', '点击用过的厕所，选择拥挤程度即可', '點擊用過的廁所，選擇擁擠程度即可', '이용한 화장실을 눌러 혼잡도를 고르기만 하면 돼요', 'Chỉ cần chạm nhà vệ sinh bạn vừa dùng và chọn mức độ đông'),
  shareNow: w('この3時間の投稿 {n}件・最新 {t}', '{n} reports in the last 3 hours · latest {t}', '近3小时{n}条上报・最新 {t}', '近3小時{n}則回報・最新 {t}', '최근 3시간 제보 {n}건 · 최신 {t}', '{n} báo cáo trong 3 giờ qua · mới nhất {t}'),
  shareSoon: w('当日、トイレの列の様子が出ます', 'Toilet lines will appear here on the day', '活动当天这里会显示厕所排队情况', '活動當天這裡會顯示廁所排隊情況', '당일 여기에 화장실 줄 상황이 표시됩니다', 'Vào ngày diễn ra, tình trạng xếp hàng sẽ hiện ở đây'),
  shareSoonHow: w('いまは場所を確認できます', 'For now, check where they are', '现在可以先查看位置', '現在可以先查看位置', '지금은 위치를 확인할 수 있어요', 'Hiện tại bạn có thể xem vị trí'),
  lastPost: w('最後の投稿', 'Last report', '最后的投稿', '最後的投稿', '마지막 제보', 'Tin cuối'),
  askLine: w('列は？', 'Line?', '排队？', '排隊？', '줄은?', 'Đông?'),
  zoom: w('トイレを押すと投稿・2本指で大きく', 'Tap a toilet to report · pinch to zoom', '点击厕所上报・双指放大', '點擊廁所回報・雙指放大', '화장실을 눌러 제보 · 두 손가락으로 확대', 'Chạm nhà vệ sinh để báo · chụm để phóng to'),
  wc: w('車いす', 'Wheelchair', '轮椅', '輪椅', '휠체어', 'Xe lăn'),
  os: w('オストメイト', 'Ostomate', '造口人士', '造口人士', '장루', 'Hậu môn nhân tạo'),
  baby: w('おむつ替え', 'Baby changing', '换尿布台', '換尿布台', '기저귀 교환', 'Thay tã'),
  babyW: w('女子トイレ内', "in women's", '女厕内', '女廁內', '여자 화장실 안', 'trong WC nữ'),
  menIn: w('男子トイレ内', "in men's", '男厕内', '男廁內', '남자 화장실 안', 'trong WC nam'),
  rooms: w('個室の数', 'Stalls', '隔间数', '隔間數', '칸 수', 'Số buồng'),
  women: w('女性用', 'Women', '女', '女', '여성', 'Nữ'),
  men: w('男性用', 'Men', '男', '男', '남성', 'Nam'),
  multi: w('多目的・共用', 'Accessible / all-gender', '无障碍・男女共用', '無障礙・男女共用', '다목적・공용', 'Đa năng / dùng chung'),
  onlyF: w('女性用 {n}か所', 'Women: {n} places', '女 {n}处', '女 {n}處', '여성 {n}곳', 'Nữ: {n} nơi'),
  onlyM: w('男性用 {n}か所', 'Men: {n} places', '男 {n}处', '男 {n}處', '남성 {n}곳', 'Nam: {n} nơi'),
  onlyU: w('多目的・共用だけの所 {n}か所', 'Accessible / all-gender only: {n}', '仅无障碍・男女共用 {n}处', '僅無障礙・男女共用 {n}處', '다목적・공용 전용 {n}곳', 'Chỉ đa năng / dùng chung: {n}'),
  askSex: { ja: 'どちらのトイレを見ますか？', en: 'Which toilets do you want to see?', zh: '您想查看哪种厕所？', 'zh-tw': '您想查看哪種廁所？', ko: '어느 화장실을 볼까요?', vi: 'Bạn muốn xem nhà vệ sinh nào?' },
  askSexNote: { ja: '次からは聞きません（あとで変えられます）', en: 'We won’t ask again. You can switch anytime with the tabs.', zh: '以后不再询问。可随时通过标签切换。', 'zh-tw': '之後不再詢問。可隨時透過分頁切換。', ko: '다음부터는 묻지 않습니다. 탭에서 언제든 바꿀 수 있습니다.', vi: 'Lần sau sẽ không hỏi lại. Bạn có thể đổi bất cứ lúc nào ở các thẻ.' },
  unsplit: w('※男女の別の案内が無いトイレは、両方に出しています', 'Toilets with no women/men info appear under both', '※未标明男女的厕所在两边都显示', '※未標明男女的廁所在兩邊都顯示', '※남녀 구분 안내가 없는 화장실은 양쪽에 표시합니다', 'Nơi không ghi rõ nam/nữ được hiện ở cả hai mục'),
  free: w('🟢 空いている順', '🟢 Least busy first', '🟢 空闲优先', '🟢 空閒優先', '🟢 한산한 순', '🟢 Vắng trước'),
  clear: w('すべて表示', 'Show all', '显示全部', '顯示全部', '모두 보기', 'Hiện tất cả'),
  limited: w('使えない日があります', 'Closed on some days', '部分日期无法使用', '部分日期無法使用', '이용할 수 없는 날이 있습니다', 'Có ngày không dùng được'),
  approx: w('位置は目安', 'approx. location', '位置为大致', '位置為大致', '위치는 대략적', 'vị trí gần đúng'),
  big: w('大きく', 'Enlarge', '放大', '放大', '크게', 'Phóng to'),
  whole: w('全体を見る', 'Whole map', '查看全图', '查看全圖', '전체 보기', 'Xem toàn bộ'),
  own: w('イベナウの簡単な図です。', 'Simplified drawing by EVENOW.', 'EVENOW 绘制的简图。', 'EVENOW 繪製的簡圖。', 'EVENOW가 그린 간략도입니다.', 'Sơ đồ đơn giản của EVENOW.'),
  official: w('公式のフロアマップを見る', 'See the official map', '查看官方地图', '查看官方地圖', '공식 안내도 보기', 'Xem bản đồ chính thức'),
  posted: w('館内に掲示の案内図', 'Map posted inside the venue', '馆内张贴的示意图', '館內張貼的示意圖', '실내에 게시된 안내도', 'Sơ đồ dán trong địa điểm'),
  site: w('会場の公式サイト', 'Venue official site', '会场官网', '會場官網', '행사장 공식 사이트', 'Trang chính thức của địa điểm'),
};
const PART: [RegExp, (m: string[]) => W][] = [
  [/^館内コンコース$/, () => w('', 'Inside, concourse', '馆内大厅通道', '館內大廳通道', '실내 콩코스', 'Bên trong, hành lang chính')],
  [/^館内(\d)階$/, (m) => w('', `Inside, floor ${m[1]}`, `馆内${m[1]}楼`, `館內${m[1]}樓`, `실내 ${m[1]}층`, `Bên trong, tầng ${m[1]}`)],
  [/^館内B(\d)階$/, (m) => w('', `Inside, B${m[1]}F`, `馆内地下${m[1]}楼`, `館內地下${m[1]}樓`, `실내 지하 ${m[1]}층`, `Bên trong, tầng hầm ${m[1]}`)],
  [/^車いす用は女子トイレ内$/, () => w('', "Wheelchair stall in the women's", '轮椅隔间在女厕内', '輪椅隔間在女廁內', '휠체어 칸은 여자 화장실 안', 'Buồng xe lăn trong WC nữ')],
  [/^車いす用は男子トイレ内$/, () => w('', "Wheelchair stall in the men's", '轮椅隔间在男厕内', '輪椅隔間在男廁內', '휠체어 칸은 남자 화장실 안', 'Buồng xe lăn trong WC nam')],
  [/^屋外$/, () => w('', 'Outdoors', '室外', '室外', '실외', 'Ngoài trời')],
  [/^女性用 個室(\d+)$/, (m) => w('', `Women: ${m[1]} stalls`, `女厕 ${m[1]}间`, `女廁 ${m[1]}間`, `여성용 ${m[1]}칸`, `Nữ: ${m[1]} buồng`)],
  [/^男性用 個室(\d+)$/, (m) => w('', `Men: ${m[1]} stalls`, `男厕隔间 ${m[1]}间`, `男廁隔間 ${m[1]}間`, `남성용 ${m[1]}칸`, `Nam: ${m[1]} buồng`)],
  [/^オストメイト対応$/, () => w('', 'Ostomy facilities', '造口人士设施', '造口人士設施', '장루 설비', 'Thiết bị cho người có hậu môn nhân tạo')],
  [/^女子トイレ内におむつ替え台$/, () => w('', "Baby changing (women's)", '女厕内换尿布台', '女廁內尿布台', '여자 화장실 내 기저귀 교환대', 'Bàn thay tã (nhà vệ sinh nữ)')],
  [/^位置は目安$/, () => w('', 'Approx. location', '位置为大致', '位置為大致', '위치는 대략', 'Vị trí gần đúng')],
  [/^使えない日あり$/, () => w('', 'Closed on some days', '部分日期不开放', '部分日期不開放', '사용할 수 없는 날 있음', 'Có ngày không dùng được')],
];
/** 館内トイレの説明の1つを外国語に。決まった言い方に無ければ null */
export function floorPart(x: string, lang: Lang): string | null {
  if (lang === 'ja') return null;
  for (const [re, f] of PART) { const m = x.match(re); if (m) return f(m)[lang]; }
  return null;
}
const NAME_EN = new Map(FLOORS.flatMap((fl) => fl.toilets.map((x) => [x.name, x.en] as const)));
export const floorName = (name: string, lang: Lang) => (lang === 'ja' ? undefined : NAME_EN.get(name));
