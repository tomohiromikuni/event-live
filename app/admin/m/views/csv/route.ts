import { isAdmin } from '@/lib/admin';
import { q } from '@/lib/db';
import { todayJST } from '@/lib/dates';
import { viewDays } from '@/lib/viewLog';
import { SRC } from '@/lib/viewSrc';

export const dynamic = 'force-dynamic';

const cell = (v: unknown) => { let s = String(v ?? ''); if (/^[=+\-@]/.test(s)) s = `'${s}`; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

/** 閲覧の記録を CSV で保存（ログイン中だけ）。件数だけで、だれが見たかは入っていない */
export async function GET(req: Request) {
  if (!(await isAdmin())) return new Response('Not found', { status: 404 });
  const byEvent = new URL(req.url).searchParams.get('t') === 'event', keys = Object.keys(SRC), names = keys.map((k) => SRC[k][1]);
  const out: unknown[][] = [];
  if (byEvent) {
    out.push(['日付', 'イベント', '都道府県', '会場', '閲覧数', '見た人', ...names]);
    const rows = await q<{ id: number; day: string; name: string; prefecture: string; venue: string; views: number; visitors: number }>(`SELECT * FROM (
      SELECT e.id, v.day, e.name, e.prefecture, COALESCE(e.venue_name, '') AS venue, v.views, v.visitors FROM event_views v JOIN events e ON e.id = v.event_id WHERE v.views > 0
      UNION ALL SELECT event_id, day, name, '', '', views, visitors FROM view_archive) x ORDER BY day DESC, views DESC`);
    const m = new Map<string, Record<string, number>>();
    for (const s of await q<{ event_id: number; day: string; src: string; views: number }>('SELECT event_id, day, src, views FROM event_view_sources')) {
      const k = `${s.event_id}:${s.day}`; (m.get(k) ?? m.set(k, {}).get(k)!)[s.src] = s.views;
    }
    for (const r of rows) { const s = m.get(`${r.id}:${r.day}`); out.push([r.day, r.name, r.prefecture, r.venue, r.views, r.visitors, ...keys.map((k) => (s ? s[k] ?? 0 : ''))]); }
  } else {
    out.push(['日付', '閲覧数', '見た人', '見られたイベント数', '投稿数', ...names]);
    for (const d of await viewDays()) { const has = Object.keys(d.src).length > 0; out.push([d.day, d.views, d.people ?? '', d.events, d.posts, ...keys.map((k) => (has ? d.src[k] ?? 0 : ''))]); }
  }
  return new Response('\uFEFF' + out.map((r) => r.map(cell).join(',')).join('\r\n'), { headers: { 'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="evenow-views-${byEvent ? 'event' : 'day'}-${todayJST()}.csv"`, 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } });
}
