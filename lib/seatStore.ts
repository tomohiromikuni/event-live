import { one, q } from './db';
import { currentClientId } from './contrib';
import { getOrCreateClientId, ipHash } from './posting';
import { isStaffOrBot } from './staff';
import { sameAct } from './goods';
import { seatDay, seatKey, seatVenue } from './seatView';
import { cellKey, seatDrawing, sideNow } from './seatMap';
import { cleanTags, SEES, seatShows, type SeatRow, type SeatShow } from './seatShow';

const YEARS = 2 * 365 * 86400e3; // 2年より前の公演は出さない（席の配置や設備が変わるため）
export type SeatMine = { area: string; side: string; depth: string; see: string; tags: string[] };

/** その会場の見え方（公開中のページの公演だけ）。この公演 → 同じ出演者の公演 → 新しい公演の順。6公演まで */
export async function seatList(e: { id: number; name: string; venue_name?: string | null }): Promise<SeatShow[]> {
  const key = seatKey(e.venue_name);
  if (!key) return [];
  const rows = (await q<SeatRow & { venue_name: string }>(`SELECT s.event_id, s.day, s.area, s.side, s.depth, s.see, s.tags, e.name, e.venue_name FROM seat_views s JOIN events e ON e.id = s.event_id
    WHERE s.hidden = 0 AND e.published = 1 AND s.created_at >= $1 ORDER BY s.created_at DESC LIMIT 3000`, [Date.now() - YEARS])).filter((r) => seatKey(r.venue_name) === key);
  const rank = (g: SeatShow) => (g.now ? 0 : sameAct(g.name, e.name) ? 1 : 2);
  return seatShows(rows.map(({ venue_name: _, ...r }) => r), e.id).sort((a, b) => rank(a) - rank(b) || b.day.localeCompare(a.day) || b.n - a.n).slice(0, 6);
}

/** 自分の投稿（直せるように） */
export async function mySeat(eventId: number, day: string): Promise<SeatMine | null> {
  const cid = await currentClientId();
  const r = cid ? await one<{ area: string; side: string; depth: string; see: string; tags: string }>('SELECT area, side, depth, see, tags FROM seat_views WHERE event_id = $1 AND day = $2 AND client_id = $3 AND hidden = 0', [eventId, day, cid]) : undefined;
  return r ? { ...r, side: sideNow(r.side), tags: r.tags.split(',').filter(Boolean) } : null;
}

/** 1人・1公演の日に1つ（もう一度送ると書きかえ）。決まった選択肢だけ・自由文は受け付けない */
export async function postSeat(b: { eventId: number; area: unknown; side: unknown; depth: unknown; see: unknown; tags: unknown }): Promise<{ ok: boolean; error?: string; list?: SeatShow[] }> {
  const e = await one<{ id: number; name: string; venue_name: string; prefecture: string; genre_slug: string; time_text: string; start_date: string; end_date: string }>(`SELECT e.id, e.name, e.venue_name, e.prefecture, g.slug AS genre_slug, e.time_text, e.start_date, e.end_date
    FROM events e JOIN genres g ON g.id = e.genre_id WHERE e.id = $1 AND e.published = 1 AND e.is_sample = 0 AND e.status = 'scheduled'`, [b.eventId]);
  const v = e && seatVenue(e), day = e && seatDay(e);
  if (!e || !v) return { ok: false, error: '投稿できませんでした' };
  if (!day) return { ok: false, error: 'この公演の見え方の受付は、終演後から3日間です' };
  const area = String(b.area ?? ''), side = String(b.side ?? ''), depth = String(b.depth ?? ''), see = String(b.see ?? ''), key = cellKey({ area, side, depth });
  // 図にある区切りだけ
  if (!seatDrawing(v.plan).cells.some((c) => c.key === key) || !SEES.some((s) => s.value === see)) return { ok: false, error: '席のあたりと、見え方を選んでください' };
  if (await isStaffOrBot()) return { ok: false, error: '運営者の端末・確認用からは投稿できません' };
  const cid = await getOrCreateClientId(), iph = await ipHash(), now = Date.now();
  const n = await one<{ n: number }>('SELECT COUNT(*)::int AS n FROM seat_views WHERE ip_hash = $1 AND created_at >= $2', [iph, now - 600_000]);
  if ((n?.n ?? 0) >= 60) return { ok: false, error: '短時間の投稿が多すぎます。少し待ってから押してください' };
  // 運営が消したもの（hidden = 1）は、書きかえても出さない
  await q(`INSERT INTO seat_views (event_id, day, area, side, depth, see, tags, client_id, ip_hash, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
    ON CONFLICT (event_id, day, client_id) DO UPDATE SET area = EXCLUDED.area, side = EXCLUDED.side, depth = EXCLUDED.depth, see = EXCLUDED.see, tags = EXCLUDED.tags`, [e.id, day, area, side, depth, see, cleanTags(b.tags).join(','), cid, iph, now]);
  return { ok: true, list: await seatList(e) };
}
