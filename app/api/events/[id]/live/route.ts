import { after, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { recentReports } from '@/lib/queries';
import { currentClientId, recordViews } from '@/lib/contrib';
import { one, q } from '@/lib/db';
import { isOver } from '@/lib/homeward';
import type { Report } from '@/lib/types';
import { latestStaff } from '@/lib/fieldStaff';
import type { StaffNow } from '@/lib/staffOptions';
import { recentGoods } from '@/lib/goodsStore';
import type { GoodsReport } from '@/lib/goods';
import { currentNotices } from '@/lib/orgNotice';
import type { OrgNotice } from '@/lib/noticeOptions';

export const dynamic = 'force-dynamic';

/**
 * 現地情報の自動更新（各閲覧者が20秒ごとに呼ぶ）。運用費を抑えるため：
 * - 全員に共通の投稿一覧は、サーバーごとに10秒だけ使い回す（閲覧者が何人いてもDBへの問い合わせは10秒に1回）
 * - 閲覧数の記録は、ブラウザのCookieで「30分に1回」に間引く
 * - 「自分の投稿」の判定は、投稿したことのあるブラウザ（匿名IDあり）のときだけ小さな問い合わせで行う
 */
const CACHE_MS = 10_000;
const SLOT_MS = 30 * 60_000;
const g = globalThis as unknown as { __liveCache?: Map<number, { at: number; reports: Report[]; ended: boolean; staff: Record<number, StaffNow>; notices: OrgNotice[]; goods: GoodsReport[] }> };
const cache = (g.__liveCache ??= new Map<number, { at: number; reports: Report[]; ended: boolean; staff: Record<number, StaffNow>; notices: OrgNotice[]; goods: GoodsReport[] }>());

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = Number((await ctx.params).id);
  const headers = { 'Cache-Control': 'no-store' };
  if (!Number.isInteger(id)) return NextResponse.json({ now: Date.now(), reports: [] }, { headers });

  let entry = cache.get(id);
  if (!entry || Date.now() - entry.at > CACHE_MS) {
    const ev = await one<{ name: string; venue_name: string; prefecture: string; genre_slug: string; time_text: string; start_date: string; end_date: string; published: number; staff_ver: number; lead_ver: number }>('SELECT e.name, e.venue_name, e.prefecture, g.slug AS genre_slug, e.time_text, e.start_date, e.end_date, e.published, e.staff_ver, e.lead_ver FROM events e JOIN genres g ON g.id = e.genre_id WHERE e.id = $1', [id]);
    const ended = !ev || !ev.published || isOver(ev); // 非公開・終了したイベントの投稿は公開しない
    // 現地スタッフの入力（公認ページでスタッフ用リンクを発行したイベントだけ読む）
    const [reports, staff, notices, goods] = ended ? [[], {}, [], []] : await Promise.all([recentReports(id), ev!.staff_ver > 0 || ev!.lead_ver > 0 ? latestStaff(id).catch(() => ({})) : Promise.resolve({}),
      ev!.lead_ver !== 0 ? currentNotices(id).catch(() => []) : Promise.resolve([]), recentGoods(id).catch(() => [])]);
    entry = { at: Date.now(), ended, reports, staff, notices, goods };
    cache.set(id, entry);
    if (cache.size > 500) cache.delete(cache.keys().next().value!);
  }
  if (entry.ended) return NextResponse.json({ now: Date.now(), reports: [] }, { headers });

  const cid = await currentClientId();
  let reports = entry.reports;
  if (cid && reports.length) {
    const mine = new Set((await q<{ id: number }>('SELECT id FROM reports WHERE event_id = $1 AND client_id = $2 AND created_at >= $3',
      [id, cid, reports[reports.length - 1].created_at])).map((r) => r.id));
    if (mine.size) reports = reports.map((r) => (mine.has(r.id) ? { ...r, mine: true } : { ...r, mine: false }));
  }
  const res = NextResponse.json({ now: Date.now(), reports, staff: entry.staff, notices: entry.notices, goods: entry.goods }, { headers });
  // 閲覧数の記録は30分に1回（同じ時間枠ならスキップ）
  const slot = `${id}:${Math.floor(Date.now() / SLOT_MS)}`;
  if ((await cookies()).get('evl_vs')?.value !== slot) {
    after(() => recordViews(id).catch(() => {})); // 返したあとに書く（自動更新を待たせない）
    res.cookies.set('evl_vs', slot, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 3600 });
  }
  return res;
}
