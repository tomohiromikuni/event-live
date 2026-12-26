import type { Q } from './db';
import type { Lang } from './i18n';
import { todayJST } from './dates';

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
  /** 2＝館内2階 / 0＝屋外 */
  floor: number;
  /** 個室の数（公式サイトに書かれているもの） */
  f: number; m: number;
  note?: 'limited';
  lat: number; lng: number;
  /** 地図の上の位置が、名前と図からの目安か（屋外の2か所は地図データのトイレと同じ場所） */
  approx?: boolean;
  /** 館内図の中の位置 */
  x: number; y: number;
};
export type Floor = { key: string; venue: string; en: string; prefecture: string; src: string; checked: string; toilets: FloorToilet[] };

export const FLOORS: Floor[] = [{
  key: 'makuhari', venue: '幕張メッセ', en: 'Makuhari Messe', prefecture: '千葉県',
  src: 'https://www.m-messe.co.jp/facility/', checked: '2026-12-26',
  toilets: [
    { ext: 'floor:makuhari:hall1', short: 'ホール1前トイレ', shortEn: 'Hall 1 toilet', name: '展示ホール1前のトイレ', en: 'Toilet by Hall 1', floor: 2, f: 8, m: 4, lat: 35.64875, lng: 140.03263, approx: true, x: 152, y: 150 },
    { ext: 'floor:makuhari:hall6', short: 'ホール6前トイレ', shortEn: 'Hall 6 toilet', name: '展示ホール6前のトイレ', en: 'Toilet by Hall 6', floor: 2, f: 7, m: 4, lat: 35.64692, lng: 140.03521, approx: true, x: 152, y: 346 },
    { ext: 'floor:makuhari:hall10', short: 'ホール10前トイレ', shortEn: 'Hall 10 toilet', name: '展示ホール10前のトイレ', en: 'Toilet by Hall 10', floor: 2, f: 5, m: 2, note: 'limited', lat: 35.65003, lng: 140.03706, approx: true, x: 318, y: 290 },
    { ext: 'floor:makuhari:conf', short: '国際会議場前トイレ', shortEn: 'Conference toilet', name: '国際会議場前のトイレ', en: 'Toilet by the Conference Hall', floor: 0, f: 3, m: 1, lat: 35.646626, lng: 140.037824, x: 168, y: 470 },
    { ext: 'floor:makuhari:parking', short: '駐車場トイレ', shortEn: 'Parking toilet', name: '幕張メッセ駐車場のトイレ', en: 'Toilet in the Messe parking lot', floor: 0, f: 30, m: 9, lat: 35.64975, lng: 140.030877, x: 38, y: 56 },
  ],
}];

const TOILETS = new Map(FLOORS.flatMap((fl) => fl.toilets.map((x) => [x.ext, { ...x, fl }] as const)));
export const floorToilet = (ext?: string | null) => (ext ? TOILETS.get(ext) : undefined);

const noteOf = (x: FloorToilet) => [x.floor ? `館内${x.floor}階` : '屋外', `女性用 個室${x.f}`, `男性用 個室${x.m}`, '車いす対応', x.note === 'limited' ? '使えない日あり' : '', x.approx ? '位置は目安' : ''].filter(Boolean).join('・');

/**
 * その会場で開かれるイベント（これから・開催中・地図あり）に、館内のトイレを施設として入れる（0円・AIなし・何回呼んでも同じ）。
 * 会場がちがうと分かったイベントからは外す（来場者の投稿があるものは残す）
 */
export async function syncVenueFloors(q: Q): Promise<number> {
  let n = 0;
  const now = Date.now(), today = todayJST();
  const [cat] = await q<{ id: number }>("SELECT id FROM spot_categories WHERE slug = 'toilet'");
  if (!cat) return 0;
  for (const fl of FLOORS) {
    const evs = await q<{ id: number }>(`SELECT id FROM events WHERE is_sample = 0 AND map_mode = 'geo' AND end_date >= $1 AND prefecture = $2 AND venue_name LIKE $3`, [today, fl.prefecture, `%${fl.venue}%`]);
    const at = Date.parse(`${fl.checked}T12:00:00+09:00`);
    for (const e of evs) {
      const have = new Map((await q<{ ext_id: string; note: string; lat: number; lng: number }>("SELECT ext_id, note, lat, lng FROM spots WHERE event_id = $1 AND source = 'venue'", [e.id])).map((s) => [s.ext_id, s]));
      let changed = 0;
      for (const [i, x] of fl.toilets.entries()) {
        const h = have.get(x.ext), note = noteOf(x);
        if (h && h.note === note && h.lat === x.lat && h.lng === x.lng) continue;
        if (h) await q("UPDATE spots SET name = $1, note = $2, lat = $3, lng = $4, src_url = $5, src_at = $6 WHERE event_id = $7 AND source = 'venue' AND ext_id = $8", [x.name, note, x.lat, x.lng, fl.src, at, e.id, x.ext]);
        else await q(`INSERT INTO spots (event_id, category_id, name, note, lat, lng, sort, generic, source, ext_id, src_url, src_at)
          VALUES ($1, $2, $3, $4, $5, $6, $7, 0, 'venue', $8, $9, $10)`, [e.id, cat.id, x.name, note, x.lat, x.lng, 50 + i, x.ext, fl.src, at]);
        changed++;
      }
      if (changed) { await q('UPDATE events SET updated_at = $1 WHERE id = $2', [now, e.id]); n += changed; }
    }
    await q(`DELETE FROM spots s USING events e WHERE e.id = s.event_id AND s.source = 'venue' AND s.ext_id LIKE $1 AND e.end_date >= $2
      AND NOT (e.prefecture = $3 AND e.venue_name LIKE $4) AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.spot_id = s.id)`, [`floor:${fl.key}:%`, today, fl.prefecture, `%${fl.venue}%`]);
  }
  return n;
}

/** 画面の文字（日本語・英語・簡体字・繁体字・韓国語・ベトナム語） */
type W = Record<Lang, string>;
const w = (ja: string, en: string, zh: string, zht: string, ko: string, vi: string): W => ({ ja, en, zh, 'zh-tw': zht, ko, vi });
export const FT = {
  open: w('館内のトイレを見る', 'See toilets inside', '查看馆内厕所', '查看館內廁所', '실내 화장실 보기', 'Xem nhà vệ sinh bên trong'),
  title: w('の館内トイレ', ' toilets', ' 馆内厕所', ' 館內廁所', ' 실내 화장실', ' – nhà vệ sinh'),
  lead: w('トイレを押すと、混み具合を見る・投稿ができます', 'Tap a toilet to see or report how busy it is', '点击厕所可查看或上报拥挤情况', '點擊廁所可查看或回報擁擠情況', '화장실을 누르면 혼잡도를 보거나 알릴 수 있습니다', 'Chạm vào nhà vệ sinh để xem hoặc báo tình trạng đông'),
  num: w('数字は個室の数。5か所とも車いす対応です。各ホールの中のトイレは入っていません。', 'Numbers are toilet stalls. All are wheelchair accessible. Toilets inside each hall are not shown.', '数字为隔间数量，均支持轮椅使用。各展厅内的厕所未列出。', '數字為隔間數量，皆可供輪椅使用。各展廳內的廁所未列出。', '숫자는 칸 수이며 모두 휠체어 이용이 가능합니다. 각 홀 안의 화장실은 표시하지 않았습니다.', 'Con số là số buồng. Tất cả đều dùng được xe lăn. Không gồm nhà vệ sinh bên trong từng hội trường.'),
  caution: w('催しによって、入れない場所・使えないトイレがあります。当日は会場の案内に従ってください。', 'Some areas or toilets may be closed depending on the event. Follow the signs at the venue.', '部分区域或厕所可能因活动而关闭，请以现场指引为准。', '部分區域或廁所可能因活動而關閉，請以現場指引為準。', '행사에 따라 들어갈 수 없는 곳이나 사용할 수 없는 화장실이 있습니다. 현장 안내를 따라 주세요.', 'Một số khu vực hoặc nhà vệ sinh có thể đóng tùy sự kiện. Hãy theo chỉ dẫn tại chỗ.'),
  own: w('イベナウが簡単に描いた図です（公式の図ではありません）。', 'Simplified drawing by EVENOW (not an official map).', 'EVENOW 绘制的简图（非官方地图）。', 'EVENOW 繪製的簡圖（非官方地圖）。', 'EVENOW가 간단히 그린 그림입니다 (공식 지도가 아닙니다).', 'Sơ đồ đơn giản do EVENOW vẽ (không phải bản đồ chính thức).'),
  official: w('公式の案内図を見る', 'See the official map', '查看官方地图', '查看官方地圖', '공식 안내도 보기', 'Xem bản đồ chính thức'),
  f: w('女', 'W', '女', '女', '여', 'Nữ'), m: w('男', 'M', '男', '男', '남', 'Nam'),
  site: w('会場の公式サイト', 'Venue official site', '会场官网', '會場官網', '행사장 공식 사이트', 'Trang chính thức của địa điểm'),
};
const PART: [RegExp, (m: string[]) => W][] = [
  [/^館内(\d)階$/, (m) => w('', `Inside, floor ${m[1]}`, `馆内${m[1]}楼`, `館內${m[1]}樓`, `실내 ${m[1]}층`, `Bên trong, tầng ${m[1]}`)],
  [/^屋外$/, () => w('', 'Outdoors', '室外', '室外', '실외', 'Ngoài trời')],
  [/^女性用 個室(\d+)$/, (m) => w('', `Women: ${m[1]} stalls`, `女厕 ${m[1]}间`, `女廁 ${m[1]}間`, `여성용 ${m[1]}칸`, `Nữ: ${m[1]} buồng`)],
  [/^男性用 個室(\d+)$/, (m) => w('', `Men: ${m[1]} stalls`, `男厕隔间 ${m[1]}间`, `男廁隔間 ${m[1]}間`, `남성용 ${m[1]}칸`, `Nam: ${m[1]} buồng`)],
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
