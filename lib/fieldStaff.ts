import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { adminPassword } from '@/lib/admin';
import { one, q } from '@/lib/db';
import { isEnded } from '@/lib/dates';
import { isStaffKind, STAFF_LEVELS, STAFF_QUEUE, STAFF_SHOW_MS, type StaffKind, type StaffNow } from '@/lib/staffOptions';

/**
 * 公認ページの「現地スタッフ」用リンク（2026-12・運営者の判断：ログインなし・QRコードで配る）。
 * リンク＝ /staff/<イベントID>-<署名>。署名はイベントIDと版（events.staff_ver）から作るので、表に鍵を置かない。
 * 「作り直す」で版を上げると、前のリンクはまとめて使えなくなる。版0＝発行していない・マイナス＝止めている（再発行は次の版＝前のリンクは戻らない）。
 * スタッフの名前・メール・端末・IPは保存しない（入力した内容と時刻だけ）。
 */
function secret() {
  return process.env.ADMIN_SECRET || 'dev-secret:' + (adminPassword() ?? '');
}
function sig(eventId: number, ver: number) {
  return createHmac('sha256', secret()).update(`staff:${eventId}:${ver}`).digest('hex').slice(0, 32);
}
export function staffToken(eventId: number, ver: number) {
  return `${eventId}-${sig(eventId, ver)}`;
}

/**
 * 責任者用リンク（/staff/<イベントID>-m<署名>・2026-12）。スタッフの入力に加えて「主催者からのお知らせ」（開催・中止など）を出せる。
 * スタッフ用とは別の版（events.lead_ver）なので、別々に作り直し・停止できる。公認ページだけで使える
 */
export function leadToken(eventId: number, ver: number) {
  return `${eventId}-m${createHmac('sha256', secret()).update(`lead:${eventId}:${ver}`).digest('hex').slice(0, 32)}`;
}

export type StaffEvent = { id: number; slug: string; name: string; end_date: string; start_date: string; staff_ver: number; lead: boolean };

/** リンクが正しく、いま使えるイベントなら返す（無効・終了・非公開なら null） */
export async function eventForToken(token: string): Promise<StaffEvent | null> {
  const m = /^(\d{1,9})-(m?[0-9a-f]{32})$/.exec(token);
  if (!m) return null;
  const e = await one<Omit<StaffEvent, 'lead'> & { published: number; lead_ver: number; official: number }>('SELECT id, slug, name, start_date, end_date, staff_ver, lead_ver, official, published FROM events WHERE id = $1', [Number(m[1])]);
  if (!e || !e.published || isEnded(e.end_date)) return null;
  const lead = m[2].startsWith('m');
  if (lead ? !(e.lead_ver > 0 && e.official) : !(e.staff_ver > 0)) return null;
  const a = Buffer.from(lead ? leadToken(e.id, e.lead_ver) : staffToken(e.id, e.staff_ver));
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b) ? { ...e, lead } : null;
}

/** 地点ごとのスタッフの最新の入力（3時間以内） */
export async function latestStaff(eventId: number): Promise<Record<number, StaffNow>> {
  const rows = await q<StaffNow>(`SELECT DISTINCT ON (spot_id) spot_id, kind, level, queue, guide, created_at::float8 AS created_at
    FROM staff_reports WHERE event_id = $1 AND created_at >= $2 ORDER BY spot_id, created_at DESC`, [eventId, Date.now() - STAFF_SHOW_MS]);
  return Object.fromEntries(rows.map((r) => [r.spot_id, { ...r, created_at: Number(r.created_at) }]));
}

/** スタッフの入力を保存する。選択肢にない値・ほかのイベントの地点は受け付けない */
export async function saveStaffReport(e: StaffEvent, input: { spotId: number; level: string; queue?: string; guide?: string }): Promise<{ ok: true } | { ok: false; error: string }> {
  const spot = await one<{ id: number; slug: string }>(`SELECT s.id, c.slug FROM spots s JOIN spot_categories c ON c.id = s.category_id
    WHERE s.id = $1 AND s.event_id = $2 AND s.source NOT IN ('user', 'venue_off')`, [input.spotId, e.id]);
  if (!spot || !isStaffKind(spot.slug)) return { ok: false, error: 'この場所には入力できません' };
  const kind: StaffKind = spot.slug;
  if (!STAFF_LEVELS[kind].some((l) => l.value === input.level)) return { ok: false, error: '選択肢を選んでください' };
  const queue = kind === 'parking' && STAFF_QUEUE.some((x) => x.value === input.queue) ? input.queue! : '';
  let guide = '';
  if (kind === 'parking' && input.guide) {
    if (input.guide === 'shuttle') guide = 'shuttle';
    else if (/^\d+$/.test(input.guide)) {
      const g = await one<{ id: number }>(`SELECT s.id FROM spots s JOIN spot_categories c ON c.id = s.category_id
        WHERE s.id = $1 AND s.event_id = $2 AND c.slug = 'parking' AND s.id <> $3`, [Number(input.guide), e.id, spot.id]);
      if (g) guide = String(g.id);
    }
  }
  // 押し間違いの連打だけ止める（同じ場所は5秒に1回）
  const last = await one<{ at: number }>('SELECT MAX(created_at)::float8 AS at FROM staff_reports WHERE spot_id = $1', [spot.id]);
  if (last?.at && Date.now() - Number(last.at) < 5000) return { ok: false, error: '少し待ってからもう一度押してください' };
  await q('INSERT INTO staff_reports (event_id, spot_id, kind, level, queue, guide, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7)',
    [e.id, spot.id, kind, input.level, queue, guide, Date.now()]);
  return { ok: true };
}
