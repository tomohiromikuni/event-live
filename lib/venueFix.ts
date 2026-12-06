import 'server-only';
import { one, q } from './db';
import { distanceM, geocode } from './osm';
import { resetAround } from './venueLocate';
import { autoMap } from './automap';
import { settleAutoPublish } from './collect/publish';
import { touchIfMapChanged, mapFingerprint } from './db';

/**
 * 開催場所の修正（問い合わせ「開催場所の修正」・2026-12）。
 * 来場者・主催者から届いた「正しい住所」か「地図で選んだ場所」を、運営が管理画面のボタンで会場の位置にする（自動では直さない＝いたずら対策）。
 * 直すと、会場の位置を「手で決めた」（loc_src = manual）にして、トイレ・駐車場・会場の範囲・臨時の位置を選び直す。元に戻せる。
 */
export type VenueReq = { address: string; lat: number | null; lng: number | null };

export function parseVenueReq(v: string | null | undefined): VenueReq | null {
  if (!v) return null;
  try {
    const o = JSON.parse(v) as { venue?: Partial<VenueReq> };
    if (!o.venue) return null;
    const lat = typeof o.venue.lat === 'number' ? o.venue.lat : null, lng = typeof o.venue.lng === 'number' ? o.venue.lng : null;
    return { address: String(o.venue.address ?? ''), lat, lng };
  } catch { return null; }
}

/** 直す先の位置（地図で選んだ場所を優先。無ければ住所を地名検索・市区町村の代表点は使わない） */
export async function venueTarget(eventId: number, r: VenueReq): Promise<{ pos: [number, number]; how: string } | null> {
  if (r.lat != null && r.lng != null) return { pos: [r.lat, r.lng], how: '地図で選んだ場所' };
  if (!r.address) return null;
  const ev = await one<{ prefecture: string; city: string }>('SELECT prefecture, city FROM events WHERE id = $1', [eventId]);
  if (!ev) return null;
  const addr = r.address.startsWith(ev.prefecture) ? r.address : `${ev.prefecture}${r.address.startsWith(ev.city) ? '' : ev.city}${r.address}`;
  const g = await geocode({ prefecture: ev.prefecture, city: ev.city, venue_name: r.address, address: addr }).catch(() => null);
  return g ? { pos: g, how: '住所から' } : null;
}

export async function applyVenueFix(inquiryId: number): Promise<string> {
  const iq = await one<{ event_id: number | null; request: string; applied_at: number }>('SELECT event_id, request, applied_at FROM inquiries WHERE id = $1', [inquiryId]);
  const r = parseVenueReq(iq?.request);
  if (!iq?.event_id || !r) return '対象のイベントが分かりません';
  if (Number(iq.applied_at) > 0) return 'すでに直しています';
  const ev = await one<{ lat: number; lng: number; loc_src: string }>('SELECT lat, lng, loc_src FROM events WHERE id = $1', [iq.event_id]);
  if (!ev) return '対象のイベントが見つかりません';
  const t = await venueTarget(iq.event_id, r);
  if (!t) return '住所から位置が分かりませんでした。地図で場所を確かめて、イベント編集から直してください';
  await q('UPDATE inquiries SET applied_prev = $1, applied_at = $2 WHERE id = $3', [JSON.stringify({ lat: ev.lat, lng: ev.lng, loc_src: ev.loc_src }), Date.now(), inquiryId]);
  await moveVenue(iq.event_id, t.pos, 'manual');
  return '';
}

export async function undoVenueFix(inquiryId: number): Promise<string> {
  const iq = await one<{ event_id: number | null; applied_prev: string; applied_at: number }>('SELECT event_id, applied_prev, applied_at FROM inquiries WHERE id = $1', [inquiryId]);
  if (!iq?.event_id || !(Number(iq.applied_at) > 0)) return 'まだ直していません';
  let prev: { lat: number; lng: number; loc_src: string };
  try { prev = JSON.parse(iq.applied_prev); } catch { return '前の状態が分かりません'; }
  await moveVenue(iq.event_id, [prev.lat, prev.lng], prev.loc_src || 'kept');
  await q("UPDATE inquiries SET applied_at = 0, applied_prev = '' WHERE id = $1", [inquiryId]);
  return '';
}

/** 会場の位置を変えて、トイレ・駐車場・会場の範囲・臨時の位置を選び直し、公開・非公開も決め直す */
async function moveVenue(eventId: number, pos: [number, number], src: string) {
  const before = await mapFingerprint(eventId).catch(() => '');
  await resetAround(eventId);
  await q('UPDATE events SET lat = $1, lng = $2, loc_src = $3, loc_at = $4, updated_at = $4 WHERE id = $5', [+pos[0].toFixed(6), +pos[1].toFixed(6), src, Date.now(), eventId]);
  if (pos[0] || pos[1]) await autoMap(eventId, { guide: false }).catch(() => '');
  await settleAutoPublish(eventId).catch(() => null);
  await touchIfMapChanged(eventId, before).catch(() => {});
}

export const dist = (a: [number, number], b: [number, number]) => Math.round(distanceM(a, b));
