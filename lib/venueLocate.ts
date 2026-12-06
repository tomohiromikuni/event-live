import 'server-only';
import { one, q } from './db';
import { fetchHtml } from './collect/web';
import { infoPages } from './collect/enrich';
import { distanceM, findNearbyByPartialName, geocode, isCityLevel } from './osm';
import { cityFromAddress } from './infoText';
import { sameName } from './collect/police';
import { todayJST } from './dates';

/**
 * 会場の位置を決める（運営者の判断・2026-12：会場の位置がずれると、近くのトイレ・駐車場も全部ずれるため）。
 * 会場はふつう公式サイトのどこかに書いてあるので、探し方で取りにいく。上ほど確か・どれも0円（AIを使わない）：
 *  ① 公式サイト（トップ＋アクセス・会場案内などのページ）に埋め込まれた Google マップ・地図のリンクの緯度経度（公式が自分で指した位置）
 *  ② 公式サイトに書かれた住所（番地まで）・events.address
 *  ③ 会場名（と地図のリンクに書かれた場所の名前）を地図データで探す（Nominatim・国土地理院・名前の部分一致）
 *  ④ 前回の開催（終わった同じ名前・同じ市区町村のイベント）で確かな方法で決めた位置を参考に（運営者の判断・2026-12・ページに「前回の開催を参考」と書く）
 *  ⑤ 見つからなければ位置は決めない（市区町村の代表点は使わない）＝公開しない
 * どれも市区町村の中（代表点から30km以内）のものだけ使う。
 */
type Geo = [number, number];
export type LocSrc = 'official_map' | 'address' | 'venue' | 'area' | 'prev' | 'none' | 'kept' | 'manual' | '';
export const LOC_LABEL: Record<string, string> = {
  official_map: '公式サイトの地図から', address: '住所から', venue: '会場名から', area: '会場の範囲（会場名で見つけた外形）から', prev: '前回の開催の位置を参考に', none: '分からない（市区町村だけ）', kept: '前のまま（地図の取り込みなど）', manual: '手で決めた', '': 'まだ調べていない',
};

const GSI_SEARCH = process.env.GSI_SEARCH_URL || 'https://msearch.gsi.go.jp/address-search/AddressSearch';
const NOMINATIM = process.env.NOMINATIM_URL || 'https://nominatim.openstreetmap.org/search';
const UA = `EVENOW-bot/1.0 (+${process.env.NEXT_PUBLIC_SITE_URL || 'https://www.evenow.jp'}/about)`;
const CITY_MAX_M = 30_000;
const inJapan = (p: Geo) => p[0] > 20 && p[0] < 46 && p[1] > 122 && p[1] < 154;
/** 地図のリンク・埋め込みのうち、駐車場・乗り場などを指すもの（会場ではない） */
const NOT_VENUE = /(駐車|パーキング|parking|シャトル|乗り場|のりば|バス停|トイレ|臨時|宿泊|ホテル|事務局|事務所|本社|役場|市役所)/i;

async function gsi(text: string): Promise<{ pos: Geo; title: string }[]> {
  try {
    const res = await fetch(`${GSI_SEARCH}?q=${encodeURIComponent(text)}`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(10000), cache: 'no-store' });
    if (!res.ok) return [];
    const hits = (await res.json()) as { geometry: { coordinates: [number, number] }; properties: { title: string } }[];
    return hits.map((h) => ({ pos: [h.geometry.coordinates[1], h.geometry.coordinates[0]] as Geo, title: h.properties.title }));
  } catch { return []; }
}

/** 市区町村の代表点（範囲の確認だけに使う。会場の位置にはしない） */
export async function cityPoint(pref: string, city: string): Promise<Geo | null> {
  if (!city) return null;
  const hits = await gsi(`${pref}${city}`);
  return hits.find((h) => isCityLevel(h.title, pref, city))?.pos ?? hits.find((h) => h.title.includes(city))?.pos ?? null;
}

/** ページの HTML から、地図の埋め込み・リンクの緯度経度と場所の名前を取り出す（AIなし） */
export function mapRefs(html: string): { pos?: Geo; name?: string; pin: boolean; ctx: string }[] {
  const out: { pos?: Geo; name?: string; pin: boolean; ctx: string }[] = [];
  // ヘッダー・フッター・メニューの地図（運営団体の事務所の場所など）は会場ではないので見ない
  const h = html.replace(/&amp;/g, '&').replace(/<(header|footer|nav|aside)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ');
  const urls: { url: string; ctx: string }[] = [];
  for (const m of h.matchAll(/<iframe\b([^>]*)>/gi)) {
    const src = m[1].match(/\b(?:data-)?src=["']([^"']+)["']/i)?.[1] ?? '';
    const title = m[1].match(/\btitle=["']([^"']*)["']/i)?.[1] ?? '';
    const before = h.slice(Math.max(0, (m.index ?? 0) - 200), m.index).replace(/<[^>]+>/g, ' ').slice(-80);
    if (/google\.[a-z.]+\/maps|maps\.google|map\.yahoo|openstreetmap\.org/i.test(src) && !/\/maps\/d\//.test(src)) urls.push({ url: src, ctx: `${title} ${before}` });
  }
  for (const m of h.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    if (!/google\.[a-z.]+\/maps|maps\.google|map\.yahoo|openstreetmap\.org/i.test(m[1]) || /\/maps\/d\//.test(m[1])) continue;
    const before = h.slice(Math.max(0, (m.index ?? 0) - 120), m.index).replace(/<[^>]+>/g, ' ').slice(-50);
    urls.push({ url: m[1], ctx: `${m[2].replace(/<[^>]+>/g, '')} ${before}` });
  }
  for (const { url, ctx } of urls) {
    let u = url;
    try { u = decodeURIComponent(url); } catch { /* そのまま */ }
    const num = '(-?\\d{1,3}\\.\\d{3,})';
    const pin = u.match(new RegExp(`!3d${num}!4d${num}`));
    const pb = u.match(new RegExp(`!2d${num}!3d${num}`));
    const at = u.match(new RegExp(`@${num},${num}`));
    const qll = u.match(new RegExp(`[?&](?:q|ll|query|center|daddr|destination|sll|mlat)=${num}(?:,|%2C|&mlon=)${num}`, 'i'));
    const yh = u.match(new RegExp(`[?&]lat=${num}&(?:lon|lng)=${num}`, 'i'));
    let pos: Geo | undefined, isPin = false;
    if (pin) { pos = [Number(pin[1]), Number(pin[2])]; isPin = true; }
    else if (qll) { pos = [Number(qll[1]), Number(qll[2])]; isPin = true; }
    else if (yh) { pos = [Number(yh[1]), Number(yh[2])]; isPin = true; }
    else if (pb) pos = [Number(pb[2]), Number(pb[1])];
    else if (at) pos = [Number(at[1]), Number(at[2])];
    if (pos && !inJapan(pos)) pos = undefined;
    // 場所の名前（「q=○○公園」「/maps/place/○○公園/」）
    let name = u.match(/[?&](?:q|query|daddr|destination)=([^&]+)/i)?.[1]?.replace(/\+/g, ' ') ?? u.match(/\/maps\/place\/([^/@?]+)/)?.[1]?.replace(/\+/g, ' ');
    if (name && /^-?\d+\.\d+/.test(name)) name = undefined;
    if (!pos && !name) continue;
    out.push({ pos, name: name?.trim().slice(0, 60), pin: isPin, ctx: ctx.replace(/\s+/g, ' ').trim().slice(0, 120) });
  }
  return out;
}

/** 本文の「住所：」「所在地」「〒」の後ろの住所（市区町村を含むものだけ） */
export function addressesIn(text: string, city: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/(?:住所|所在地|会場住所|開催場所|会場)[\s:：]*([^\n]{6,60})|〒\s?\d{3}[-－ー]?\d{4}\s*([^\n]{6,60})/g)) {
    const a = (m[1] ?? m[2] ?? '').replace(/[（(].*$/, '').replace(/\s*(TEL|電話|☎).*$/i, '').trim();
    if (city && a.includes(city) && /\d|[０-９]|丁目|番地/.test(a)) out.push(a);
  }
  return [...new Set(out)].slice(0, 3);
}

/** 会場名を地図データで探す（市区町村の中だけ） */
async function byName(name: string, pref: string, city: string, cp: Geo | null): Promise<Geo | null> {
  const n = name.split(/[、,，/／]|ほか|及び|および/)[0].replace(/(周辺|一帯|付近|特設会場|特設ステージ|かいわい|界隈|一円|内)$/g, '').replace(/[（(][^）)]*[）)]/g, '').trim();
  if (n.length < 2) return null;
  const near = (p: Geo) => inJapan(p) && (!cp || distanceM(cp, p) <= CITY_MAX_M);
  // Nominatim（施設・公園などの名前に強い。1秒に1回まで・ここでは1回）
  try {
    const res = await fetch(`${NOMINATIM}?format=jsonv2&countrycodes=jp&accept-language=ja&limit=5&q=${encodeURIComponent(`${n} ${city || pref}`)}`,
      { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(8000), cache: 'no-store' });
    if (res.ok) {
      const hits = (await res.json()) as { lat: string; lon: string; display_name: string; category?: string; class?: string; type: string; addresstype?: string }[];
      for (const h of hits) {
        const cls = h.category ?? h.class ?? '';
        if (cls === 'boundary' || (cls === 'place' && /^(city|town|village|county|state|province|municipality|suburb|quarter|neighbourhood|hamlet|isolated_dwelling|locality)$/.test(h.type))) continue;
        if (city && !h.display_name.replace(/\s/g, '').includes(city)) continue;
        const p: Geo = [Number(h.lat), Number(h.lon)];
        if (near(p)) return p;
      }
    }
  } catch { /* 次の方法で */ }
  // 国土地理院（市区町村の代表点は使わない）
  const g = await geocode({ prefecture: pref, city, venue_name: n, address: '' }).catch(() => null);
  if (g && near(g)) return g;
  // 名前の部分一致（OpenStreetMap・市区町村の代表点から15km以内・8割以上が重なるもの）
  if (cp) {
    const p = await findNearbyByPartialName(cp, n, 15_000, 0.8).catch(() => null);
    if (p && near(p)) return p;
  }
  return null;
}

/** 会場の位置を探す（見つからなければ null） */
/** 確かな方法で決めた位置（前回の開催を参考にするときに使ってよいもの） */
const GOOD_SRC = ['official_map', 'address', 'venue', 'area'];

export async function locateVenue(ev: { id?: number; name?: string; prefecture: string; city: string; venue_name: string; address: string; official_url: string; source_url: string }):
  Promise<{ pos: Geo; src: LocSrc; how: string } | null> {
  const city = (ev.city || cityFromAddress(ev.address)).trim();
  const cp = await cityPoint(ev.prefecture, city);
  const near = (p: Geo) => inJapan(p) && (!cp || distanceM(cp, p) <= CITY_MAX_M);
  // ① 公式サイト（トップ＋アクセス・会場案内のページ）の地図
  const roots = [ev.official_url, ev.source_url].filter((u, i, a) => u && /^https?:/.test(u) && a.indexOf(u) === i);
  const refs: ReturnType<typeof mapRefs> = [];
  let texts = '';
  const seen = new Set<string>();
  for (const root of roots) {
    const html = await fetchHtml(root).catch(() => null);
    if (!html) continue;
    seen.add(root);
    refs.push(...mapRefs(html));
    texts += `\n${html.replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>|<\/(p|div|li|tr|dd|dt|td|th)>/gi, '\n').replace(/<[^>]+>/g, ' ')}`;
    for (const sub of infoPages(html, root)) {
      if (seen.has(sub) || seen.size >= 4) continue;
      seen.add(sub);
      const h = await fetchHtml(sub).catch(() => null);
      if (!h) continue;
      refs.push(...mapRefs(h));
      texts += `\n${h.replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>|<\/(p|div|li|tr|dd|dt|td|th)>/gi, '\n').replace(/<[^>]+>/g, ' ')}`;
    }
  }
  const venueRefs = refs.filter((r) => !NOT_VENUE.test(r.ctx) || /会場/.test(r.ctx));
  const withPos = venueRefs.filter((r) => r.pos && near(r.pos));
  const labeled = withPos.filter((r) => /会場/.test(r.ctx));
  // 違う場所を指す地図がいくつもあり、どれが会場か分からないときは使わない（1km以上離れたもの）
  const spread = withPos.some((a) => withPos.some((b) => distanceM(a.pos!, b.pos!) > 1000));
  const pick = labeled.length ? labeled : spread ? [] : withPos;
  const pinned = pick.find((r) => r.pin) ?? pick[0];
  if (pinned?.pos) return { pos: pinned.pos, src: 'official_map', how: '公式サイトの地図から' };
  // ② 住所（番地まで書かれたもの）
  const addrs = [...(/\d|[０-９]|丁目|番地/.test(ev.address) ? [ev.address] : []), ...addressesIn(texts.replace(/&nbsp;/g, ' '), city)];
  for (const a of addrs) {
    const hit = (await gsi(a)).find((h) => h.title.includes(city) && !isCityLevel(h.title, ev.prefecture, city) && near(h.pos));
    if (hit) return { pos: hit.pos, src: 'address', how: `住所（${a.slice(0, 30)}）から` };
  }
  // ③ 会場名・地図のリンクに書かれた場所の名前
  const names = [ev.venue_name, ...venueRefs.map((r) => r.name ?? '')].filter((n, i, a) => n && n.length >= 2 && a.indexOf(n) === i).slice(0, 3);
  for (const n of names) {
    const p = await byName(n, ev.prefecture, city, cp);
    if (p) return { pos: p, src: 'venue', how: `会場名（${n.slice(0, 30)}）から` };
  }
  // 町名までの住所（番地なし）は最後に（市区町村の代表点よりは近い）
  if (ev.address && !addrs.includes(ev.address)) {
    const hit = (await gsi(ev.address)).find((h) => h.title.includes(city) && !isCityLevel(h.title, ev.prefecture, city) && near(h.pos));
    if (hit) return { pos: hit.pos, src: 'address', how: `住所（${ev.address.slice(0, 30)}）から` };
  }
  // 前回の開催（別の行に残っている終わったイベント）：同じ都道府県・同じ市区町村・同じ名前で、確かな方法で位置を決めたもの
  if (ev.name) {
    const past = await q<{ name: string; city: string; lat: number; lng: number }>(`SELECT name, city, lat, lng FROM events
      WHERE id <> $1 AND prefecture = $2 AND end_date < $3 AND loc_src IN ('official_map', 'address', 'venue', 'area') AND (lat <> 0 OR lng <> 0) ORDER BY end_date DESC LIMIT 200`,
      [ev.id ?? 0, ev.prefecture, todayJST()]).catch(() => []);
    const hit = past.find((p) => sameName(p.name, ev.name!) && (!city || !p.city || p.city === city) && near([p.lat, p.lng]));
    if (hit) return { pos: [hit.lat, hit.lng], src: 'prev', how: '前回の開催の位置を参考に' };
  }
  return null;
}

/**
 * 会場の位置を確かめて、必要なら直す。位置が変わった（150m以上）・分からなくなったときは、
 * 前の位置から選んだトイレ・駐車場（地図データ・来場者の投稿が無いもの）と会場の範囲を外し、
 * 名前から置いた公式の臨時・仮設の位置も探し直しにする（新しい位置で選び直すため）。
 * 手で決めた位置・マイマップなどで描いた地図のイベントは触らない。
 */
export async function ensureVenue(eventId: number, opts: { force?: boolean } = {}): Promise<{ changed: boolean; message: string }> {
  const ev = await one<{ id: number; name: string; prefecture: string; city: string; venue_name: string; address: string; official_url: string; source_url: string; lat: number; lng: number; loc_src: string; loc_at: number; drawn: boolean; area: boolean }>(
    `SELECT e.id, e.name, e.prefecture, e.city, e.venue_name, e.address, e.official_url, e.source_url, e.lat, e.lng, e.loc_src, e.loc_at,
      EXISTS (SELECT 1 FROM spots s WHERE s.event_id = e.id AND s.generic = 0 AND s.source = '') AS drawn,
      EXISTS (SELECT 1 FROM map_shapes m WHERE m.event_id = e.id AND m.style = 'venue') AS area FROM events e WHERE e.id = $1`, [eventId]);
  if (!ev) return { changed: false, message: '' };
  if (ev.loc_src === 'manual' || ev.drawn) return { changed: false, message: '' };
  if (!opts.force && ev.loc_src && (ev.lat || ev.lng) && Date.now() - Number(ev.loc_at) < 30 * 86400_000) return { changed: false, message: '' };
  const found = await locateVenue(ev);
  const cur: Geo | null = ev.lat || ev.lng ? [ev.lat, ev.lng] : null;
  // 会場の範囲（会場名で見つけた公園などの外形）がすでにあれば、公式サイトの地図で別の場所と分かったときだけ動かす
  if (found && ev.area && cur && found.src !== 'official_map') {
    await q('UPDATE events SET loc_src = $1, loc_at = $2 WHERE id = $3', ['area', Date.now(), eventId]);
    return { changed: false, message: '' };
  }
  if (!found && ev.area && cur) {
    await q('UPDATE events SET loc_src = $1, loc_at = $2 WHERE id = $3', ['area', Date.now(), eventId]);
    return { changed: false, message: '' };
  }
  if (found) {
    const moved = !cur || distanceM(cur, found.pos) > 150;
    if (moved) {
      await resetAround(eventId);
      await q('UPDATE events SET lat = $1, lng = $2 WHERE id = $3', [+found.pos[0].toFixed(6), +found.pos[1].toFixed(6), eventId]);
    }
    await q('UPDATE events SET loc_src = $1, loc_at = $2 WHERE id = $3', [found.src, Date.now(), eventId]);
    return { changed: moved, message: moved ? `会場の位置を${found.how}${cur ? `直しました（前の位置から約${Math.round(distanceM(cur, found.pos) / 100) / 10}km）` : '決めました'}` : '' };
  }
  // 見つからない：いまの位置が市区町村の代表点なら使わない（会場の印も、そこから選んだトイレ・駐車場も出さない）
  const city = (ev.city || cityFromAddress(ev.address)).trim();
  const cp = await cityPoint(ev.prefecture, city);
  if (cur && cp && distanceM(cur, cp) < 300) {
    await resetAround(eventId);
    await q('UPDATE events SET lat = 0, lng = 0, loc_src = $1, loc_at = $2 WHERE id = $3', ['none', Date.now(), eventId]);
    return { changed: true, message: '会場の位置が市区町村の代表点だったため、使わないことにしました（会場が分かれば地図を作り直します）' };
  }
  // 同じページ（毎年同じURL）で前に確かな方法で決めた位置はそのまま使う。半年以上前に決めたもの＝前回の開催のものは「前回の開催を参考」と書く
  const src = cur && GOOD_SRC.includes(ev.loc_src) ? (Date.now() - Number(ev.loc_at) > 180 * 86400_000 ? 'prev' : ev.loc_src) : cur && ev.loc_src === 'prev' ? 'prev' : cur ? 'kept' : 'none';
  // 確かな方法で決めた位置をそのまま使うときは、決めた時刻（loc_at）を動かさない（半年たったら「前回の開催を参考」になるように）
  if (src === ev.loc_src && GOOD_SRC.includes(src)) return { changed: false, message: '' };
  await q('UPDATE events SET loc_src = $1, loc_at = $2 WHERE id = $3', [src, Date.now(), eventId]);
  return { changed: false, message: '' };
}

/** 前の会場の位置から選んだもの（地図データのトイレ・駐車場・会場の範囲・名前から置いた臨時の位置）を外す。来場者の投稿があるものは残す */
export async function resetAround(eventId: number) {
  await q(`DELETE FROM spots s WHERE s.event_id = $1 AND s.source = 'osm' AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.spot_id = s.id)`, [eventId]);
  await q(`DELETE FROM map_shapes WHERE event_id = $1 AND style = 'venue'`, [eventId]);
  await q(`UPDATE spots s SET lat = 0, lng = 0, generic = 1, note = regexp_replace(note, '位置は[^・]*$', '地図の位置は未確認')
    WHERE s.event_id = $1 AND s.source = 'official_temp' AND s.generic = 0 AND s.note ~ '位置は[^・]*$' AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.spot_id = s.id)`, [eventId]);
}
