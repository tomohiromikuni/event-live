import { NextResponse } from 'next/server';
import { headers } from 'next/headers';
import { q, tx } from '@/lib/db';
import { todayJST, addDays } from '@/lib/dates';
import { isStaffOrBot } from '@/lib/staff';
import { ipHash } from '@/lib/posting';
import { currentClientId } from '@/lib/contrib';

const SOURCES = new Set(['search', 'x', 'line', 'share', 'qr', 'insta', 'sns', 'internal', 'direct', 'other']);
const BOT_RE = /bot|crawler|spider|slurp|preview|facebookexternalhit|headless|lighthouse/i;

/**
 * イベントページの閲覧を1回記録する（管理画面のアナリティクス用）。
 * ブラウザでページが表示されたときだけ送られる（検索ロボット・リンクの先読みは数えない）。
 * 管理者としてログイン中の閲覧は数えない。
 */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as { eventId?: unknown; src?: unknown } | null;
  if (!b || !Number.isInteger(b.eventId)) return NextResponse.json({ ok: false }, { status: 400 });
  const ua = (await headers()).get('user-agent') ?? '';
  if (!ua || BOT_RE.test(ua) || (await isStaffOrBot())) return NextResponse.json({ ok: true, counted: false });

  const eventId = b.eventId as number;
  const day = todayJST();
  const viewer = (await currentClientId()) ?? `ip:${await ipHash()}`;
  await tx(async (tq) => {
    const exists = await tq('SELECT 1 FROM events WHERE id = $1 AND published = 1', [eventId]);
    if (exists.length === 0) return;
    const isNew = (await tq(`INSERT INTO event_view_seen (event_id, day, viewer) VALUES ($1, $2, $3)
      ON CONFLICT DO NOTHING RETURNING 1`, [eventId, day, viewer])).length > 0;
    await tq(`INSERT INTO event_views (event_id, day, views, visitors) VALUES ($1, $2, 1, $3)
      ON CONFLICT (event_id, day) DO UPDATE SET views = event_views.views + 1, visitors = event_views.visitors + $3`,
      [eventId, day, isNew ? 1 : 0]);
    // その日にサイトを見た人の数（同じ人は、いくつのページを見ても1日1回・2026-12-31）
    if (isNew && (await tq('SELECT 1 FROM event_view_seen WHERE day = $1 AND viewer = $2 LIMIT 2', [day, viewer])).length === 1)
      await tq('INSERT INTO view_days (day, people) VALUES ($1, 1) ON CONFLICT (day) DO UPDATE SET people = view_days.people + 1', [day]);
    // どこから来たか（件数だけ・運営者の依頼 2026-12）
    const src = typeof b.src === 'string' && SOURCES.has(b.src) ? b.src : 'other';
    await tq(`INSERT INTO view_sources (day, src, views) VALUES ($1, $2, 1) ON CONFLICT (day, src) DO UPDATE SET views = view_sources.views + 1`, [day, src]);
    await tq(`INSERT INTO event_view_sources (event_id, day, src, views) VALUES ($1, $2, $3, 1)
      ON CONFLICT (event_id, day, src) DO UPDATE SET views = event_view_sources.views + 1`, [eventId, day, src]);
  });
  // 見分け用の行は前日分まであれば足りるので、ときどき古いものを消す
  if (Math.random() < 0.02) {
    await q('DELETE FROM event_view_seen WHERE day < $1', [addDays(day, -2)]);
    // 閲覧の件数（event_views・view_sources・event_view_sources・view_days）は消さない（運営者の依頼 2026-12-31）
    await q('DELETE FROM goods_tips WHERE created_at < $1', [Date.now() - 30 * 86400e3]); // 書いてもらった売り切れの商品名は30日で消す（プライバシーポリシー）
    await q('DELETE FROM want_limits WHERE day < $1', [addDays(day, -1)]);
    await q('DELETE FROM wants WHERE created_at < $1', [Date.now() - 365 * 86400e3]); // 知りたい情報の答えは1年で消す（プライバシーポリシー）
  }
  return NextResponse.json({ ok: true, counted: true });
}
