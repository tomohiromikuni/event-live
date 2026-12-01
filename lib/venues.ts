import 'server-only';
import { one, q } from './db';
import { todayJST } from './dates';
import type { EventCard } from './types';

/**
 * 会場ページ（「大通公園の駐車場・トイレ」）：同じ都道府県・同じ会場名のイベントをまとめ、会場の常設の駐車場・トイレを1ページに。
 * 主役は会場の施設（イベントの一覧ではない＝ポータルにしない）。会場の表は作らず、イベントの会場名から作る。
 * 常設の施設（OpenStreetMap など）がある会場だけ。臨時・仮設はイベントごとの情報なのでイベントページに任せる。
 */
export const venuePath = (pref: string, venue: string) => `/venues/${encodeURIComponent(pref)}/${encodeURIComponent(venue)}`;
/** 会場ページを作れる最低限の施設の数 */
export const MIN_VENUE_SPOTS = 3;
/** 会場名として使える名前か（「御幸通り、青空公園、PH通り…」のように場所を並べたものや長すぎる名前は、文章・会場ページに使わない） */
export const goodVenueName = (v: string) => !!v && v.length <= 25 && !/[、,，/／]|ほか|他各所|各所|市内|町内|周辺一帯|一帯|など/.test(v);

export type VenueData = { pref: string; venue: string; city: string; lat: number; lng: number; baseEventId: number; events: EventCard[]; spotCount: number };

/** 会場ページの中身。施設は「いちばん新しく地図を作ったイベント」のものを使う（同じ会場なら常設の施設は同じ） */
export async function venueData(pref: string, venue: string): Promise<VenueData | null> {
  const base = await one<{ id: number; city: string; lat: number; lng: number; n: number }>(`SELECT e.id, e.city, e.lat, e.lng,
      (SELECT COUNT(*)::int FROM spots s WHERE s.event_id = e.id AND s.generic = 0 AND s.source = 'osm') AS n
    FROM events e WHERE e.prefecture = $1 AND e.venue_name = $2 AND e.published = 1 AND e.is_sample = 0 AND (e.lat <> 0 OR e.lng <> 0)
    ORDER BY n DESC, e.automap_at DESC LIMIT 1`, [pref, venue]);
  if (!base || base.n < MIN_VENUE_SPOTS) return null;
  const events = await q<EventCard>(`SELECT e.*, g.name AS genre_name, g.icon AS genre_icon, g.slug AS genre_slug, g.color AS genre_color
    FROM events e JOIN genres g ON g.id = e.genre_id
    WHERE e.prefecture = $1 AND e.venue_name = $2 AND e.published = 1 AND e.is_sample = 0 AND e.end_date >= $3 AND e.status <> 'canceled'
    ORDER BY e.start_date LIMIT 20`, [pref, venue, todayJST()]);
  return { pref, venue, city: base.city, lat: base.lat, lng: base.lng, baseEventId: base.id, events, spotCount: base.n };
}

/** 会場ページのある会場（サイトマップ・イベントページからのリンク用） */
export async function venueList(): Promise<{ pref: string; venue: string }[]> {
  const rows = await q<{ pref: string; venue: string }>(`SELECT DISTINCT e.prefecture AS pref, e.venue_name AS venue FROM events e
    WHERE e.published = 1 AND e.is_sample = 0 AND e.venue_name <> '' AND (e.end_date >= $1 OR e.recurring = 1)
      AND (SELECT COUNT(*) FROM spots s WHERE s.event_id = e.id AND s.generic = 0 AND s.source = 'osm') >= $2
    LIMIT 5000`, [todayJST(), MIN_VENUE_SPOTS]).catch(() => []);
  return rows.filter((r) => goodVenueName(r.venue));
}
