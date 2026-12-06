import type { Q } from './db';
import { capOf, distanceM, distToRing, EXTEND, MIN_EACH } from './osm';

type Geo = [number, number];

/**
 * 会場から離れたトイレ・駐車場（OpenStreetMap から自動で入れたもの）を外す（運営者の判断・2026-12：遠い施設に価値はない）。
 * 距離は会場の範囲のふち（無ければ会場の位置）から。種類ごとの距離は osm.ts の capOf（取り込みと同じ基準）。
 * 来場者の投稿があるものは残す。会場の位置が範囲の外なら、先に範囲の真ん中へ直す。終わったイベントは触らない。
 */
export async function pruneFarSpots(q: Q): Promise<void> {
  const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
  const evs = await q<{ id: number; lat: number; lng: number; special: number }>(
    `SELECT id, lat, lng, (police = 1 OR special = 1)::int AS special FROM events WHERE end_date >= $1 AND (lat <> 0 OR lng <> 0)`, [today]);
  for (const e of evs) {
    const shape = (await q<{ coords: string }>("SELECT coords FROM map_shapes WHERE event_id = $1 AND style = 'venue' LIMIT 1", [e.id]))[0];
    const ring = shape ? (JSON.parse(shape.coords) as Geo[]) : null;
    let center: Geo = [e.lat, e.lng];
    if (ring && ring.length > 2 && distToRing(center, ring) > 0) {
      center = [+(ring.reduce((s, p) => s + p[0], 0) / ring.length).toFixed(6), +(ring.reduce((s, p) => s + p[1], 0) / ring.length).toFixed(6)];
      await q('UPDATE events SET lat = $1, lng = $2 WHERE id = $3', [center[0], center[1], e.id]);
    }
    const spots = await q<{ id: number; lat: number; lng: number; note: string; slug: string }>(`SELECT s.id, s.lat, s.lng, s.note, c.slug FROM spots s
      JOIN spot_categories c ON c.id = s.category_id WHERE s.event_id = $1 AND s.source = 'osm' AND s.generic = 0
      AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.spot_id = s.id)`, [e.id]);
    const withD = spots.map((s) => ({ ...s, d: ring && ring.length > 2 ? distToRing([s.lat, s.lng], ring) : distanceM(center, [s.lat, s.lng]) })).sort((a, b) => a.d - b.d);
    for (const cat of ['toilet', 'parking']) {
      const list = withD.filter((s) => s.slug === cat);
      const inside = list.filter((s) => s.d <= capOf(s.slug, s.note, !!e.special)).length;
      // 範囲の中が3か所未満なら、範囲の1.5倍までの近いものを3か所になるまで残す（取り込みと同じ基準）
      let room = Math.max(0, MIN_EACH - inside);
      for (const s of list) {
        const cap = capOf(s.slug, s.note, !!e.special);
        if (s.d <= cap) continue;
        if (room > 0 && s.d <= cap * EXTEND) { room--; continue; }
        await q('DELETE FROM spots WHERE id = $1', [s.id]);
      }
    }
  }
}
