import 'server-only';
import type { Q } from './db';
import { cityFromAddress } from './infoText';

/**
 * 会場マップの自動作成（第1段階）：会場の周りにある「常設の」トイレ・駐車場を OpenStreetMap から取り込む。
 * - 会場の位置：住所 → 国土地理院の地名検索（無料）で緯度経度にする
 * - 施設：OpenStreetMap（月1回作り直す自前の抽出データ。無いときは Overpass API。無料。出典「© OpenStreetMap contributors」を表示）
 * 仮設トイレ・臨時駐車場は OSM に無いので、ここでは取り込めない（第2段階でガイドマップから推定する予定）。
 * 人の手での位置合わせはしない。名前が無い施設は「会場から北へ約200m」のように方角と距離で呼ぶ。
 */
const GSI_SEARCH = process.env.GSI_SEARCH_URL || 'https://msearch.gsi.go.jp/address-search/AddressSearch';
// Overpass API はよく混雑するので、だめなら別のサーバーで試す（どれも無料の公開サーバー）
const OVERPASS = process.env.OSM_OVERPASS_URL ? [process.env.OSM_OVERPASS_URL] : [
  'https://overpass-api.de/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];
const UA = `EVENOW-bot/1.0 (+${process.env.NEXT_PUBLIC_SITE_URL || 'https://www.evenow.jp'}/about)`;

/**
 * 探す範囲と件数（運営者の判断・2026-11：数は多いほうが役に立つ。見づらさは一覧の「ほかの○か所」と地図のまとめた丸で解決）。
 * 特別なイベント（警察の交通規制のお知らせに載っている・管理画面で「特別」にしたもの）は、会場が広く人も多いので大きく広げる。
 */
/**
 * 出す範囲（運営者の判断・2026-12：会場から離れたトイレ・駐車場に価値はない。遠いものは出さず、近いものだけを確実に）。
 * 距離は会場の範囲（公園などの外形）があればその「ふち」から、無ければ会場の位置から。範囲の外に1つも無くても、遠くまで広げて埋めない。
 * - toilet：公共トイレ ／ shop：コンビニ・駅 ／ store：スーパー・デパート ／ parking：駐車場
 */
/** 駐車場は ふつう700m（徒歩約9分）・大型イベント1km（徒歩約13分）。遠くに停める人は公式の臨時駐車場（距離の決まりなしで出す）を使う（運営者の判断 2026-12） */
export const LIMITS = {
  normal: { toilet: 600, shop: 400, store: 500, parking: 700, wide: 1000, maxToilet: 15, maxParking: 15, maxShop: 6, maxStore: 4, maxFac: 6, ring: 20 },
  special: { toilet: 1000, shop: 600, store: 800, parking: 1000, wide: 1500, maxToilet: 30, maxParking: 30, maxShop: 12, maxStore: 8, maxFac: 12, ring: 40 },
} as const;
/** 範囲の中の施設が少ない（この数未満の）ときだけ、範囲をこの倍率まで広げて足りない分を近い順に足す（2026-12） */
export const MIN_EACH = 3;
export const EXTEND = 1.5;
/** 種類ごとの「ここまで」の距離（m）。取り込み・作り直し・古いデータの掃除で同じ基準を使う */
export function capOf(cat: string, note: string, special: boolean): number {
  const L = special ? LIMITS.special : LIMITS.normal;
  if (cat === 'parking') return L.parking;
  if (/^コンビニのトイレ/.test(note)) return L.shop;
  if (/^(スーパー|デパート・商業施設)のトイレ/.test(note)) return L.store;
  return L.toilet;
}
export const RADIUS_M = LIMITS.normal.toilet;       // 会場の中心からこの範囲（トイレ）
/** 駐車場は車で来る人向けなので少し広く */
export const PARKING_RADIUS_M = LIMITS.normal.parking;
/** 探すいちばん外側（会場の位置から） */
export const WIDE_M = 1500;

type Geo = [number, number];

/** 住所・会場名から緯度経度を求める（見つからなければ null。推測はしない） */
export async function geocode(e: { prefecture: string; city: string; venue_name: string; address: string }): Promise<Geo | null> {
  // 市区町村が分からないと、同じ名前の別の場所（例：札幌の「にぎわい広場」）を拾ってしまうので、位置を決めない
  const city = (e.city || cityFromAddress(e.address)).trim();
  if (!city) return null;
  const queries = [e.address, e.venue_name && `${e.prefecture}${e.city || city}${e.venue_name}`].filter((x): x is string => !!x && x.length >= 2);
  for (const q of queries) {
    try {
      const res = await fetch(`${GSI_SEARCH}?q=${encodeURIComponent(q)}`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(10000), cache: 'no-store' });
      if (!res.ok) continue;
      const hits = (await res.json()) as { geometry: { coordinates: [number, number] }; properties: { title: string } }[];
      // 同じ名前が全国にある場合があるので、都道府県が一致するものだけを使う
      // 都道府県と市区町村が一致するものだけを使う（同じ名前が全国にあるため）
      // 市区町村だけの位置（「福岡県小郡市」＝市の代表点）は会場の位置にしない（2026-12：会場と離れた所に地図ができるため）
      const hit = hits.find((h) => (!e.prefecture || h.properties.title.startsWith(e.prefecture)) && h.properties.title.includes(city)
        && !isCityLevel(h.properties.title, e.prefecture, city));
      if (hit) return [hit.geometry.coordinates[1], hit.geometry.coordinates[0]];
    } catch { /* 次の候補で試す */ }
  }
  return null;
}

/** 地名検索の結果が市区町村そのもの（代表点）か。「福岡県小郡市」「小郡市」→ true、「福岡県小郡市小郡」→ false */
export function isCityLevel(title: string, pref: string, city: string): boolean {
  const t = title.replace(/\s/g, '');
  const rest = t.replace(pref, '').replace(/^.{1,4}郡/, '');
  return rest === '' || rest === city || rest === city.replace(/^.{1,4}郡/, '');
}

type OsmEl = { type: string; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> };
export type Facility = { cat: 'toilet' | 'parking'; extId: string; name: string; note: string; lat: number; lng: number; dist: number };

export function distanceM(a: Geo, b: Geo) {
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (b[0] - a[0]) * rad, dLng = (b[1] - a[1]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
function direction(from: Geo, to: Geo) {
  const dy = to[0] - from[0], dx = (to[1] - from[1]) * Math.cos(from[0] * Math.PI / 180);
  const deg = (Math.atan2(dx, dy) * 180) / Math.PI;
  return ['北', '北東', '東', '南東', '南', '南西', '西', '北西'][Math.round(((deg + 360) % 360) / 45) % 8];
}
const roundDist = (m: number) => (m < 100 ? '100m以内' : `約${Math.round(m / 50) * 50}m`);

/**
 * 日本全国の OpenStreetMap から抜き出したトイレ・駐車場（0.1度ごとのファイル）。
 * .github/workflows/osm-data.yml が月1回作り直して osm-data ブランチに置く。© OpenStreetMap contributors（ODbL）
 */
export const TILES_BASE = process.env.OSM_TILES_URL || 'https://raw.githubusercontent.com/tomohiromikuni/event-live/osm-data';
type TileExtra = { k?: string; o?: string; a?: number; l?: number; c?: number; x?: number; v?: string; f?: string; s?: string };
type TileRow = [string, number, number, number, string?, string?, string?, string?, TileExtra?];

/** 点から多角形（会場の範囲）までの距離（中なら0）。おおよそ（頂点と辺までの最短） */
export function distToRing(p: Geo, ring: Geo[]): number {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [yi, xi] = ring[i], [yj, xj] = ring[j];
    if ((yi > p[0]) !== (yj > p[0]) && p[1] < ((xj - xi) * (p[0] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  if (inside) return 0;
  const k = Math.cos(p[0] * Math.PI / 180);
  let best = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const ax = (a[1] - p[1]) * k, ay = a[0] - p[0], bx = (b[1] - p[1]) * k, by = b[0] - p[0];
    const dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy;
    const t = len ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len)) : 0;
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy) * 111_000);
  }
  return best;
}
/** 会場の範囲から、この距離までを探す（範囲が分かるとき） */
export const RING_MARGIN_M = 300;

/** どこにでもある言葉（地下・市営・第2・北 など）だけの駐車場・トイレの名前か。固有の部分が2文字以上残らないもの */
export const plainLotName = (name: string) => name.normalize('NFKC')
  .replace(/駐車場|パーキング|トイレ|お手洗い?|公衆|公共|地下|地上|立体|平面|屋上|屋外|屋内|有料|無料|月極|来客用?|来場者用?|お客様用?|一般|専用|共同|臨時|仮設|特設|[県市町村区公民]営|公園|広場|会場|男子|女子|男女|多目的|多機能|車椅子|車いす|第?[0-9一二三四五六七八九十]+|[東西南北左右前後横裏上下中用の]|[a-z]/gi, '').length < 2;

/** 全国の抽出データから、名前が一致するトイレ・駐車場を探す（会場から3km以内）。公式が案内する駐車場の位置合わせに使う */
export async function findFacilityByName(center: Geo, name: string, kind: 'toilet' | 'parking', radius = 3000): Promise<Geo | null> {
  const n = (s: string) => s.normalize('NFKC').replace(/[\s・()（）「」]/g, '').toLowerCase();
  const want = n(name).replace(/(臨時|仮設|特設)/g, '');
  if (want.length < 3) return null;
  const els = await fromTiles(center, undefined, radius).catch(() => null);
  if (!els) return null;
  const amen = kind === 'toilet' ? 'toilets' : 'parking';
  // 施設の名前の部分（「○○小学校グラウンド」「○○小学校 第2駐車場」→「○○小学校」）でも比べる（2026-12：臨時駐車場を地図にのせる割合を上げる）
  const core = (s: string) => s.replace(/^(駐車場|パーキング|トイレ|会場)[:：]?/, '').replace(/(第?[0-9０-９一二三四五六七八九十]+)?(駐車場|パーキング|トイレ|お手洗い|グラウンド|グランド|校庭|運動場|広場|前|横|裏)$/g, '').replace(/(第?[0-9０-９一二三四五六七八九十]+)$/, '');
  const wc = core(want);
  const same = (o: string) => o === want || o.includes(want) || (want.includes(o) && o.length >= 4) || (wc.length >= 3 && core(o) === wc);
  // 「地下駐車場」「市営駐車場」のように、どこにでもある言葉だけの名前は手がかりにしない（2026-12-26：幕張の「県営第二地下駐車場」が7km離れた船橋の「地下駐車場」に置かれた）。
  // 名前がまったく同じで、会場から500m以内のときだけ使う
  const hits = els.filter((e) => {
    if (e.tags?.amenity !== amen || !e.tags?.name) return false;
    const o = n(e.tags.name);
    if (!plainLotName(want) && !plainLotName(o)) return same(o);
    return o === want && distanceM(center, [e.lat!, e.lon!]) <= 500;
  });
  if (!hits.length) return null;
  hits.sort((a, b) => distanceM(center, [a.lat!, a.lon!]) - distanceM(center, [b.lat!, b.lon!]));
  return [hits[0].lat!, hits[0].lon!];
}

async function fromTiles(center: Geo, ring?: Geo[], radius = WIDE_M): Promise<OsmEl[] | null> {
  const get = async (path: string) => {
    const res = await fetch(`${TILES_BASE}/${path}`, { signal: AbortSignal.timeout(8000), next: { revalidate: path === 'meta.json' ? 3600 : 86400 } });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`tiles ${res.status}`);
    return res.json();
  };
  const meta = (await get('meta.json')) as { tiles: string[]; built?: string; count?: number } | null;
  if (!meta?.tiles?.length) return null; // データがまだ無い → Overpass で取る
  const ver = meta.built ? `?v=${meta.built}-${meta.count ?? 0}` : ''; // 作り直した日と件数を付けて、古いタイルの控え（1日）を使わない（同じ日に作り直しても変わる）
  const have = new Set(meta.tiles);
  const [lat, lng] = center;
  // 探す四角：会場の範囲が分かればその外側300mまで、無ければ中心から1.5km
  const pts: Geo[] = ring?.length ? ring : [center];
  const m = radius; // 範囲があるときも、範囲のふちから radius まで（駐車場は少し離れていても使うため。種類ごとの距離は pick で絞る）
  const dLat = m / 111_000, dLng = m / (111_000 * Math.cos(lat * Math.PI / 180));
  const la0 = Math.min(...pts.map((p) => p[0])) - dLat, la1 = Math.max(...pts.map((p) => p[0])) + dLat;
  const lo0 = Math.min(...pts.map((p) => p[1])) - dLng, lo1 = Math.max(...pts.map((p) => p[1])) + dLng;
  const keys = new Set<string>();
  for (let a = Math.floor(la0 * 10); a <= Math.floor(la1 * 10); a++) for (let b = Math.floor(lo0 * 10); b <= Math.floor(lo1 * 10); b++) keys.add(`${a}_${b}`);
  const rows: TileRow[] = [];
  for (const k of keys) if (have.has(k)) rows.push(...((await get(`t/${k}.json${ver}`)) as TileRow[] ?? []));
  const TYPES: Record<string, string> = { n: 'node', w: 'way', r: 'relation' };
  return rows
    // パチンコ店（v: 'p'）は出さない（運営者の判断・2026-12。抽出データに残っていても使わない）
    .filter((r) => !(r[8] && typeof r[8] === 'object' && (r[8] as TileExtra).v === 'p'))
    .filter((r) => (ring?.length ? distToRing([r[2], r[3]], ring) <= radius : distanceM(center, [r[2], r[3]]) <= radius))
    .map(([k, id, la, lo, name = '', fee = '', capacity = '', wheelchair = '', x = {}]) => {
      const ex = (x || {}) as TileExtra;
      const tags: Record<string, string> = { amenity: k[0] === 't' ? 'toilets' : k[0] === 'p' ? 'parking' : '' };
      if (k[0] === 'b') { tags['x:stop'] = ex.v === 'S' ? 'station' : 'bus_stop'; } // 駅・バス停（乗り場の位置合わせ用）
      if (name) tags.name = name;
      if (fee) tags.fee = fee;
      if (capacity) tags.capacity = capacity;
      if (wheelchair) tags.wheelchair = wheelchair;
      if (ex.k) tags.parking = { m: 'multi-storey', u: 'underground', s: 'surface' }[ex.k] ?? '';
      if (ex.o) tags.operator = ex.o;
      if (ex.f) tags.charge = ex.f;
      if (ex.a) tags['x:area'] = String(ex.a);
      if (ex.l) tags['building:levels'] = String(ex.l);
      if (ex.c) tags.changing_table = 'yes';
      if (ex.s === 'f') { tags.female = 'yes'; tags.male = 'no'; }
      if (ex.s === 'm') { tags.male = 'yes'; tags.female = 'no'; }
      if (ex.x) tags.unisex = 'yes';
      if (ex.v === 'c') { tags.shop = 'convenience'; tags.amenity = ''; }
      if (ex.v === 'r') { tags.railway = 'station'; tags.amenity = ''; }
      if (ex.v === 'm') { tags.highway = 'rest_area'; tags.amenity = ''; }
      if (ex.v === 'g') { tags.amenity = 'townhall'; }
      if (ex.v === 'u' || ex.v === 'd') { tags.shop = ex.v === 'u' ? 'supermarket' : 'department_store'; tags.amenity = ''; }
      if (ex.v === 's') { tags.railway = 'station'; tags.toilets = 'yes'; tags.amenity = ''; }
      return { type: TYPES[k[1]] ?? 'node', id, lat: la, lon: lo, tags };
    });
}

/** イベントの来場者が使う場所ではない役所（手続きの窓口・国や県の出先機関） */
export const OFFICE_RE = /県税|税務署|税事務所|法務局|地方法務|財務事務所|財務局|年金事務所|労働基準監督|ハローワーク|公共職業安定所|警察署|交番|裁判所|検察|税関|入国管理|出入国|運輸支局|自動車検査|保健所|児童相談所|土木事務所|振興局|農林事務所|合同庁舎|総合庁舎|地方事務所|県民局|出先機関|森林管理署|自衛隊|刑務所|拘置所/;

/** 会場の周りの常設トイレ・駐車場を OSM から取る（距離の近い順・種類ごとに上限あり） */
export async function fetchFacilities(center: Geo, o: { patient?: boolean; ring?: Geo[]; special?: boolean } = {}): Promise<Facility[]> {
  const L = o.special ? LIMITS.special : LIMITS.normal;
  const [lat, lng] = center;
  // 1回の検索で済ませ、サーバーの負担を軽くする（混んでいても通りやすくするため）
  const query = `[out:json][timeout:25];(nwr(around:${L.wide},${lat},${lng})[amenity~"^(toilets|parking)$"];nwr(around:${L.toilet},${lat},${lng})[shop~"^(convenience|supermarket|department_store|mall)$"];nwr(around:${L.toilet},${lat},${lng})[railway=station][name];nwr(around:${L.toilet},${lat},${lng})[highway~"^(services|rest_area)$"][name];nwr(around:${L.toilet},${lat},${lng})[amenity~"^(townhall|community_centre|library)$"][name];);out center tags;`;
  // まず自前の抽出データ（月1回作り直す・osm-data ブランチ）から読む。読めなかったときだけ公開の Overpass サーバーに問い合わせる
  let els: OsmEl[] | null = await fromTiles(center, o.ring, L.wide).catch(() => null);
  const errs: string[] = [];
  // 最初のサーバーは少し長めに待つ（公開サーバーは混んでいると10秒以上かかることがあるため）。やり直し専用の実行（patient）では長めに待つ
  for (const [i, url] of (els ? [] : OVERPASS).entries()) {
    const host = new URL(url).hostname;
    try {
      const res = await fetch(url, {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': UA, Accept: 'application/json' },
        body: `data=${encodeURIComponent(query)}`, signal: AbortSignal.timeout(o.patient ? (i === 0 ? 20000 : 10000) : (i === 0 ? 10000 : 5000)), cache: 'no-store',
      });
      if (!res.ok) { errs.push(`${host}:${res.status}`); continue; }
      els = ((await res.json()) as { elements: OsmEl[] }).elements ?? [];
      break;
    } catch (e) {
      const name = e instanceof Error ? (e.name === 'TimeoutError' || e.name === 'AbortError' ? '時間切れ' : (e.cause as { code?: string })?.code || e.message) : String(e);
      errs.push(`${host}:${name}`);
    }
  }
  // 原因が分かるよう、サーバーごとの結果を残す（「接続できません」の文言は翌日の再試行の判定にも使う）
  if (!els) throw new Error(`OpenStreetMap からの取得に失敗しました（接続できません：${errs.join('、')}）`);
  // 駅の中のお店（コンビニ・スーパー・デパート）は、お店のトイレとして出さない（2026-12・運営者の依頼）。
  // 地図データに「駅の中」の印が無いので、駅の位置から150m以内のお店を駅の中とみなして外す
  const stations = els.filter((e) => e.tags?.['x:stop'] === 'station' && e.lat != null).map((e) => [e.lat!, e.lon!] as Geo);
  if (stations.length) {
    els = els.filter((e) => {
      const t = e.tags ?? {};
      const isStore = t.amenity !== 'toilets' && t.shop && ['convenience', 'supermarket', 'department_store', 'mall'].includes(t.shop);
      if (!isStore || e.lat == null) return true;
      return !stations.some((st) => distanceM(st, [e.lat!, e.lon!]) <= 150);
    });
  }
  const out: Facility[] = [];
  for (const el of els) {
    const t = el.tags ?? {};
    if (t['x:stop']) continue; // 駅・バス停の行（乗り場の位置合わせ用）はトイレ・駐車場にしない
    const p: Geo | null = el.lat != null ? [el.lat, el.lon!] : el.center ? [el.center.lat, el.center.lon] : null;
    if (!p) continue;
    // コンビニ（トイレが無いと書かれていないもの）・トイレありの駅もトイレとして扱う（説明に種類を書く）
    const shop = t.amenity !== 'toilets' && t.amenity !== 'parking' && t.shop === 'convenience' && t.toilets !== 'no' ? 'c'
      : t.amenity !== 'toilets' && t.amenity !== 'parking' && t.toilets === 'yes' && (t.railway === 'station' || t.public_transport === 'station') ? 's'
      // だれでも使える公共のトイレ（2026-12・運営者の依頼）：駅（トイレの記載なし）・道の駅／SA・PA・役所／公民館／図書館。名前のあるものだけ
      : t.toilets !== 'no' && (t['name:ja'] || t.name) && (t.railway === 'station' || t.public_transport === 'station') ? 'r'
      : t.toilets !== 'no' && (t['name:ja'] || t.name) && ['services', 'rest_area'].includes(t.highway ?? '') ? 'm'
      : t.toilets !== 'no' && (t['name:ja'] || t.name) && ['townhall', 'community_centre', 'library'].includes(t.amenity ?? '') ? 'g'
      // スーパー（u）・デパート／ショッピングモール（d）（2026-12・運営者の依頼）。名前の無いものは場所が分かりにくいので入れない
      : t.amenity !== 'toilets' && t.amenity !== 'parking' && t.toilets !== 'no' && (t['name:ja'] || t.name || t['brand:ja'] || t.brand)
        && ['supermarket', 'department_store', 'mall'].includes(t.shop ?? '') ? (t.shop === 'supermarket' ? 'u' : 'd') : '';
    const cat = t.amenity === 'toilets' || shop ? 'toilet' : t.amenity === 'parking' ? 'parking' : null;
    if (!cat) continue;
    // 手続きに来た人のための役所（県税事務所・法務局・税務署など）のトイレ・駐車場は出さない（運営者の依頼 2026-12。市役所・町村役場・区役所・公民館・図書館は出す）
    if (OFFICE_RE.test(t['name:ja'] || t.name || '')) continue;
    // 一般の人が使えないもの（関係者用・店の客専用など）は除く
    if (['private', 'no', 'customers', 'permissive_members', 'staff', 'delivery'].includes(t.access ?? '')) continue;
    if (cat === 'parking' && ['street_side', 'lane'].includes(t.parking ?? '')) continue;
    const dist = distanceM(center, p);
    const where = `会場から${direction(center, p)}へ${roundDist(dist)}`;
    const name = (t['name:ja'] || t.name || (['c', 'u', 'd'].includes(shop) ? t['brand:ja'] || t.brand : '') || '').trim();
    const notes = cat === 'parking' ? [
      { 'multi-storey': '立体', underground: '地下' }[t.parking ?? ''] ?? '',
      t.fee === 'yes' && !chargeText(t['charge:ja'] || t.charge) ? '有料' : t.fee === 'no' ? '無料' : '',
      chargeText(t['charge:ja'] || t.charge),
      parkingScale(t),
      t.operator ? `運営：${t.operator.slice(0, 20)}` : '', // 画面には出さない（コインパーキングの見分け用・2026-12）
      name ? where : '',
    ] : [
      shop === 'c' ? 'コンビニのトイレ（お店の判断で使えないことがあります）' : shop === 's' ? '駅のトイレ（改札の中のことがあります）'
        : shop === 'u' ? 'スーパーのトイレ（営業時間内・お店の判断で使えないことがあります）' : shop === 'd' ? 'デパート・商業施設のトイレ（営業時間内）'
        : shop === 'r' ? '駅のトイレ（改札の中のことがあります・無い駅もあります）' : shop === 'm' ? '道の駅・SA/PAのトイレ（24時間）' : shop === 'g' ? '公共施設のトイレ（開館時間内）' : '',
      t.wheelchair === 'yes' ? '車いす対応' : '',
      t.changing_table === 'yes' ? 'おむつ替え台' : '',
      t.unisex === 'yes' ? '男女共用' : '',
      t.female === 'yes' && t.male !== 'yes' ? '女性用のみ' : t.male === 'yes' && t.female !== 'yes' ? '男性用のみ' : '',
      name ? where : '',
    ];
    const dRing = o.ring?.length ? distToRing(p, o.ring) : dist;
    out.push({
      cat, extId: `${el.type}/${el.id}`, dist: dRing, lat: p[0], lng: p[1],
      name: (name ? name : `${shop === 'c' ? 'コンビニ' : cat === 'toilet' ? 'トイレ' : '駐車場'}（${where}）`).slice(0, 60),
      note: notes.filter(Boolean).join('・').slice(0, 100),
    });
  }
  // 同じ名前で200m以内のもの（駅が駅舎・ホームなどで二重に登録されているなど）は1つにまとめる
  out.sort((a, b) => a.dist - b.dist);
  for (let i = out.length - 1; i >= 0; i--) {
    const f = out[i];
    if (/（会場から/.test(f.name)) continue;
    if (out.some((g, j) => j < i && g.cat === f.cat && g.name === f.name && distanceM([g.lat, g.lng], [f.lat, f.lng]) < 200)) out.splice(i, 1);
  }
  // 種類ごとに、決まった距離（capOf）の内側だけを近い順で上限まで。外側に広げて埋めることはしない（遠い施設は役に立たないため）
  // 会場の範囲が分かるときは、範囲のふちからの距離で選び、広い会場では端から端までばらけるように選ぶ
  // トイレは3つに分けて上限：公共トイレ／コンビニ・駅／スーパー・デパート（お店どうしで枠を取り合わないように）
  const kindOfT = (f: Facility) => (/^コンビニのトイレ/.test(f.note) ? 'shop' : /^(スーパー|デパート・商業施設)のトイレ/.test(f.note) ? 'store'
    : /^(駅|道の駅・SA\/PA|公共施設)のトイレ/.test(f.note) ? 'fac' : 'pub');
  const pick = (cat: 'toilet' | 'parking', kind: 'pub' | 'shop' | 'store' | 'fac' = 'pub') => {
    const all = out.filter((f) => f.cat === cat && (cat !== 'toilet' || kindOfT(f) === kind) && f.dist <= capOf(cat, f.note, !!o.special)).sort((a, b) => a.dist - b.dist);
    const max = cat === 'parking' ? L.maxParking : kind === 'shop' ? L.maxShop : kind === 'store' ? L.maxStore : kind === 'fac' ? L.maxFac : L.maxToilet;
    if (o.ring?.length && kind === 'pub') return spread(all, Math.min(max, L.ring));
    return all.slice(0, max);
  };
  const chosen = [...pick('toilet'), ...pick('toilet', 'fac'), ...pick('toilet', 'shop'), ...pick('toilet', 'store'), ...pick('parking')];
  // 範囲の中に少ししか無いとき（3か所未満）だけ、範囲の1.5倍まで広げて近い順に3か所まで足す（運営者の依頼 2026-12：1つずつしか無いのは不便）
  for (const cat of ['toilet', 'parking'] as const) {
    const have = chosen.filter((f) => f.cat === cat).length;
    if (have >= MIN_EACH) continue;
    const extra = out.filter((f) => f.cat === cat && !chosen.includes(f) && f.dist <= capOf(cat, f.note, !!o.special) * EXTEND)
      .sort((a, b) => a.dist - b.dist).slice(0, MIN_EACH - have);
    chosen.push(...extra);
  }
  return chosen;
}

/**
 * 駐車場の料金（OpenStreetMap の charge）を日本語の短い形に。書かれていなければ空（推測しない）。
 * 例：「300 JPY/hour」→「料金：300円／1時間」、「1000 JPY/day」→「料金：1,000円／1日」、日本語で書かれたものはそのまま。
 */
export function chargeText(raw?: string): string {
  const s = (raw ?? '').trim();
  if (!s) return '';
  const unit = (u: string) => ({ hour: '1時間', h: '1時間', hr: '1時間', day: '1日', d: '1日', entry: '1回', visit: '1回', night: '1泊' } as Record<string, string>)[u.toLowerCase()] ?? '';
  const m = s.match(/^([\d,.]+)\s*(JPY|yen|円|¥)\s*(?:\/\s*(\d+)?\s*(minutes?|mins?|min|hours?|hour|hr|h|day|d|entry|visit|night))?$/i);
  if (m) {
    const yen = Number(m[1].replace(/,/g, '')).toLocaleString('ja-JP');
    const n = m[3], u = m[4] ?? '';
    const per = /^min/i.test(u) ? `${n ?? 1}分` : u ? (n && n !== '1' ? `${n}${unit(u.replace(/s$/, '')).replace('1', '')}` : unit(u.replace(/s$/, ''))) : '';
    return `料金：${yen}円${per ? `／${per}` : ''}`;
  }
  // 日本語で書かれたもの（「最初の1時間無料、以降100円/30分」など）は短くしてそのまま
  if (/[ぁ-んァ-ヶ一-龠]/.test(s)) return `料金：${s.slice(0, 30)}`;
  return '';
}

/** 駐車場の規模の目安（台数が書かれていればそれ、無ければ地図上の広さ×階数から。1台あたり約30m²） */
function parkingScale(t: Record<string, string>): string {
  const cap = /^\d+$/.test(t.capacity ?? '') ? Number(t.capacity) : 0;
  const est = cap || (Number(t['x:area'] ?? 0) * Math.max(1, Number(t['building:levels'] ?? 1))) / 30;
  if (!est) return '';
  const size = est >= 150 ? '大' : est >= 30 ? '中' : '小';
  return cap ? `規模：${size}（約${cap}台）` : `規模：${size}（目安）`;
}

/** 近いものから順に、すでに選んだものと離れているものを選ぶ（同じ場所に固まらないように） */
function spread(list: Facility[], n: number): Facility[] {
  if (list.length <= n) return list;
  const chosen: Facility[] = [list[0]];
  while (chosen.length < n) {
    let best: Facility | null = null, bestD = -1;
    for (const f of list) {
      if (chosen.includes(f)) continue;
      const d = Math.min(...chosen.map((c) => distanceM([c.lat, c.lng], [f.lat, f.lng]))) - f.dist * 0.5;
      if (d > bestD) { bestD = d; best = f; }
    }
    if (!best) break;
    chosen.push(best);
  }
  return chosen;
}

export type OsmImportResult = { ok: boolean; message: string; added?: number };

/**
 * イベントに取り込む。見取り図（手で描いた図面）のイベントには混ぜない。
 * かんたん表示のイベントは「地図」表示に切り替え、シャトルバス・飲食などの位置の無い項目はカードにそのまま残す。
 * 位置の無い「トイレ」「駐車場（周辺）」の項目は、まだ投稿が無ければ外す（実際の場所に置き換わるため）。
 */
export async function importOsmFacilities(tq: Q, eventId: number, o: { patient?: boolean } = {}): Promise<OsmImportResult> {
  const ev = (await tq<{ id: number; prefecture: string; city: string; venue_name: string; address: string; lat: number; lng: number; map_mode: string; special: number }>(
    'SELECT id, prefecture, city, venue_name, address, lat, lng, map_mode, (police = 1 OR special = 1)::int AS special FROM events WHERE id = $1', [eventId]))[0];
  if (!ev) return { ok: false, message: 'イベントが見つかりません' };
  if (ev.map_mode === 'canvas') {
    const [{ n }] = await tq<{ n: number }>('SELECT COUNT(*)::int AS n FROM spots WHERE event_id = $1 AND generic = 0', [eventId]);
    if (n > 0) return { ok: false, message: '見取り図で描いたマップがあるため、自動取得は行いません' };
  }
  let center: Geo | null = ev.lat || ev.lng ? [ev.lat, ev.lng] : null;
  if (!center) {
    center = await geocode(ev);
    if (!center) return { ok: false, message: '会場の位置が分かりませんでした（住所か会場名を確認してください）' };
    await tq('UPDATE events SET lat = $1, lng = $2 WHERE id = $3', [center[0], center[1], eventId]);
  }
  // 会場の範囲（薄い点線）が分かれば、その周りから探す
  const venue = (await tq<{ coords: string }>("SELECT coords FROM map_shapes WHERE event_id = $1 AND style = 'venue' LIMIT 1", [eventId]))[0];
  const ring = venue ? (JSON.parse(venue.coords) as Geo[]) : undefined;
  let found: Facility[];
  try { found = await fetchFacilities(center, { ...o, ring, special: !!ev.special }); } catch (e) {
    // つながらなかった：1時間ごとのやり直し（/api/cron/osm-retry）の対象にする
    await tq('UPDATE events SET osm_pending = 1 WHERE id = $1', [eventId]);
    throw e;
  }
  await tq('UPDATE events SET osm_pending = 0 WHERE id = $1', [eventId]);
  // 今回の基準に入らなかった前の施設（会場の位置が直る前に拾ったもの・前の広い範囲で拾ったもの）は外す。来場者の投稿があるものは残す
  const keep = new Set(found.map((f) => f.extId));
  const old = await tq<{ id: number; ext_id: string }>(`SELECT s.id, s.ext_id FROM spots s WHERE s.event_id = $1 AND s.source = 'osm'
    AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.spot_id = s.id)`, [eventId]);
  for (const s of old) if (!keep.has(s.ext_id)) await tq('DELETE FROM spots WHERE id = $1', [s.id]);
  if (found.length === 0) return { ok: true, added: 0, message: `会場の周り（${(ev.special ? LIMITS.special.wide : LIMITS.normal.wide) / 1000}km以内）に、OpenStreetMap に登録されたトイレ・駐車場はありませんでした` };

  const cats = new Map((await tq<{ id: number; slug: string }>("SELECT id, slug FROM spot_categories WHERE slug IN ('toilet', 'parking')")).map((c) => [c.slug, c.id]));
  const have = new Set((await tq<{ ext_id: string }>("SELECT ext_id FROM spots WHERE event_id = $1 AND source = 'osm'", [eventId])).map((r) => r.ext_id));
  let added = 0;
  for (const [i, f] of found.entries()) {
    // すでにある施設は、説明（種類・有料無料・規模・設備）を新しい情報で更新する
    if (have.has(f.extId)) { await tq("UPDATE spots SET note = $1 WHERE event_id = $2 AND source = 'osm' AND ext_id = $3", [f.note, eventId, f.extId]); continue; }
    await tq(`INSERT INTO spots (event_id, category_id, name, note, lat, lng, sort, generic, source, ext_id)
      VALUES ($1, $2, $3, $4, $5, $6, $7, 0, 'osm', $8)`, [eventId, cats.get(f.cat)!, f.name, f.note, f.lat, f.lng, 100 + i, f.extId]);
    added++;
  }
  // 位置の無い汎用の「トイレ」「駐車場」項目は、投稿が無ければ外す（実際の場所に置き換え）
  for (const cat of new Set(found.map((f) => f.cat))) {
    await tq(`DELETE FROM spots s WHERE s.event_id = $1 AND s.generic = 1 AND s.source = '' AND s.category_id = $2
      AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.spot_id = s.id)`, [eventId, cats.get(cat)!]);
  }
  // 地図として表示（背景は国土地理院の地図）
  if (ev.map_mode !== 'geo') await tq("UPDATE events SET map_mode = 'geo' WHERE id = $1", [eventId]);
  // カテゴリがイベント個別の設定で隠れないようにする
  const own = await tq<{ category_id: number }>('SELECT category_id FROM event_categories WHERE event_id = $1', [eventId]);
  if (own.length) for (const c of cats.values()) await tq('INSERT INTO event_categories (event_id, category_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [eventId, c]);
  const nT = found.filter((f) => f.cat === 'toilet').length, nP = found.filter((f) => f.cat === 'parking').length;
  return { ok: true, added, message: `OpenStreetMap から トイレ ${nT}件・駐車場 ${nP}件 を見つけました（新しく追加 ${added}件）` };
}

/** 全国の抽出データを作った日（osm-data の meta.json）。読めなければ空 */
export async function osmDataBuilt(): Promise<string> {
  const res = await fetch(`${TILES_BASE}/meta.json`, { signal: AbortSignal.timeout(8000), next: { revalidate: 3600 } }).catch(() => null);
  const m = res?.ok ? ((await res.json().catch(() => null)) as { built?: string; count?: number } | null) : null;
  return m?.built ? `${m.built}-${m.count ?? 0}` : ''; // 同じ日に作り直しても見分けられるよう件数も
}

/**
 * シャトルバスの乗り場を、地図データの駅・バス停の名前から探す（会場から3km以内・0円）。
 * 「○○駅東口」→ ○○駅、「○○駅前バス停」→ バス停「○○駅前」。見つからなければ null（推測で置かない）。
 */
export async function findStopByName(center: Geo, name: string): Promise<Geo | null> {
  const n = (s: string) => s.normalize('NFKC').replace(/[\s・()（）「」]/g, '').toLowerCase();
  const els = await fromTiles(center, undefined, 3000).catch(() => null);
  if (!els) return null;
  const stops = els.filter((e) => e.tags?.['x:stop'] && e.tags?.name);
  const near = (list: OsmEl[]) => list.sort((a, b) => distanceM(center, [a.lat!, a.lon!]) - distanceM(center, [b.lat!, b.lon!]))[0];
  // 鉄道会社の名前（JR・近鉄・関東鉄道など）とかっこ書きは外す（地図データの駅名は「長島」「石岡」のように会社名が無い）
  const want = n(name.replace(/[（(][^）)]*[）)]/g, '')).replace(/(臨時|無料)?(シャトルバス|シャトル|臨時バス|直通バス|バス)?(乗り場|のりば|乗車場|乗降場|発着場|停留所|バス停)/g, '')
    .replace(/^(臨時|無料|シャトルバス|シャトル)+/, '').replace(/^(jr|近鉄|名鉄|東急|京急|京王|小田急|西武|東武|阪急|阪神|京阪|南海|西鉄|相鉄|関東鉄道|つくばexpress|つくばエクスプレス|ゆりかもめ|地下鉄|市営地下鉄|東京メトロ|都営)/, '');
  // ①バス停の名前がそのまま入っている（「○○駅前」「○○入口」など）
  const bus = stops.filter((e) => e.tags!['x:stop'] === 'bus_stop' && n(e.tags!.name).length >= 3 && (want === n(e.tags!.name) || want.includes(n(e.tags!.name))));
  if (bus.length) { const b = near(bus); return [b.lat!, b.lon!]; }
  // ②「○○駅」が入っている → その駅（東口・西口などの細かい場所は分からないので目安）
  const m = want.match(/^(.+?)駅/);
  if (m && m[1].length >= 2) {
    const st = stops.filter((e) => e.tags!['x:stop'] === 'station' && n(e.tags!.name).replace(/駅$/, '') === m[1]);
    if (st.length) { const s = near(st); return [s.lat!, s.lon!]; }
  }
  return null;
}

/** 名前のくらべ方：かな・記号・長音のちがいをそろえる */
const looseName = (s: string) => s.normalize('NFKC').replace(/[\s・･()（）「」【】\[\]ー－-]/g, '').toLowerCase();
/** どこにでも付く言葉（これだけが合っても同じ場所とはいえない） */
const GENERIC_WORDS = /(臨時|仮設|特設|無料|有料|第[0-9一二三四五六七八九十]+|駐車場|パーキング|トイレ|乗り場|乗降場|バス停|グラウンド|グランド|運動場|校庭|跡地|敷地|広場|公園|小学校|中学校|高等学校|高校|専門学校|大学|学校|コミュニティセンター|コミュニティーセンター|センター|公民館|会館|体育館|ホール|駅|東口|西口|南口|北口|前|周辺|付近|市立|町立|村立|県立|府立|都立)/g;
function bigrams(s: string): Set<string> {
  const out = new Set<string>();
  for (let i = 0; i < s.length - 1; i++) out.add(s.slice(i, i + 2));
  return out;
}

/**
 * 会場の近く（3km以内）で、名前が部分的に合う場所を探す（運営者の依頼 2026-12：「○○コミュニティーセンター」が地図では「○○地区コミュニティセンター」など、完全に同じでなくても使う）。
 * 公開の Overpass で、名前の特徴的な部分（「上灘」「倉吉総合看護」など）を含む名前つきの場所を集め、
 * 名前の重なり（2文字ずつの一致の割合）がいちばん大きいものを選ぶ。重なりが小さい（別の施設らしい）ときは使わない。0円。
 */
export async function findNearbyByPartialName(center: Geo, name: string, maxM = 3000, minScore = 0.5): Promise<Geo | null> {
  const raw = name.replace(/[（(][^）)]*[）)]/g, '').normalize('NFKC');
  const full = looseName(raw);
  // 特徴的な部分（どこにでも付く言葉を外した残り）。長音などをそろえる前に外す（「センター」の「ー」で外れないように）
  const parts = raw.replace(GENERIC_WORDS, ' ').split(/[\s・･()（）「」]+/).map(looseName).filter((p) => p.length >= 2 && /[ぁ-んァ-ヶ一-龠a-z]/.test(p));
  if (!parts.length) return null;
  const re = parts.slice(0, 3).map((p) => p.replace(/[.*+?^${}()|[\]\\"]/g, '')).join('|');
  const query = `[out:json][timeout:15];nwr(around:${maxM},${center[0]},${center[1]})["name"~"${re}"];out center 40;`;
  let els: OsmEl[] | null = null;
  for (const url of OVERPASS.slice(0, 2)) {
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': UA, Accept: 'application/json' },
        body: `data=${encodeURIComponent(query)}`, signal: AbortSignal.timeout(10000), cache: 'no-store' });
      if (!res.ok) continue;
      els = ((await res.json()) as { elements: OsmEl[] }).elements ?? [];
      break;
    } catch { /* 次のサーバーで */ }
  }
  if (!els?.length) return null;
  const want = bigrams(full);
  let best: { p: Geo; score: number; d: number } | null = null;
  for (const el of els) {
    const n = looseName(el.tags?.name ?? '');
    const lat = el.lat ?? el.center?.lat, lng = el.lon ?? el.center?.lon;
    if (!n || lat == null || lng == null) continue;
    const have = bigrams(n);
    let common = 0;
    for (const b of want) if (have.has(b)) common++;
    // 重なりの割合（短いほうの名前を基準に）。片方がもう片方を含めば1
    // 地図の名前が地名だけ（「上灘」）のときは、地区の真ん中になるので少し下げる（ほかに良い候補があればそちら）
    const score = n.includes(full) ? 1 : full.includes(n) ? (n.length >= 4 ? 0.8 : 0.6) : common / Math.max(1, Math.min(want.size, have.size));
    const d = distanceM(center, [lat, lng]);
    if (d > maxM) continue;
    if (!best || score > best.score + 0.05 || (Math.abs(score - best.score) <= 0.05 && d < best.d)) best = { p: [lat, lng], score, d };
  }
  // 半分以上が重なっていれば同じ場所とみる（「上灘公民館」と「上灘コミュニティセンター」のような、特徴の部分だけ合う別の施設は使わない）
  return best && best.score >= minScore ? best.p : null;
}
