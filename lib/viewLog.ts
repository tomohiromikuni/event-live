import 'server-only';
import { q } from './db';

/** 閲覧の記録（運営者の依頼 2026-12-31「しっかり残しておいて」）。日ごと・イベントごとの件数だけ・消さない */
export type DayRow = { day: string; views: number; events: number; people: number | null; posts: number; src: Record<string, number> };
export async function viewDays(): Promise<DayRow[]> {
  const rows = await q<{ day: string; views: number; events: number; people: number | null }>(`SELECT v.day, SUM(v.views)::int AS views, SUM(v.n)::int AS events, MAX(p.people)::int AS people FROM (
      SELECT day, SUM(views) AS views, COUNT(*) FILTER (WHERE views > 0) AS n FROM event_views GROUP BY day
      UNION ALL SELECT day, SUM(views), COUNT(*) FROM view_archive GROUP BY day) v LEFT JOIN view_days p ON p.day = v.day GROUP BY v.day ORDER BY v.day DESC`);
  const jst = `to_char(to_timestamp(created_at / 1000) AT TIME ZONE 'Asia/Tokyo', 'YYYY-MM-DD')`;
  const posts = await q<{ day: string; n: number }>(`SELECT day, COUNT(*)::int AS n FROM (SELECT ${jst} AS day FROM reports WHERE hidden = 0 AND ip_hash <> 'seed' UNION ALL SELECT ${jst} FROM goods_reports WHERE hidden = 0) x GROUP BY day`);
  const src = await q<{ day: string; src: string; views: number }>('SELECT day, src, views FROM view_sources WHERE views > 0');
  const pm = new Map(posts.map((p) => [p.day, p.n])), sm = new Map<string, Record<string, number>>();
  for (const s of src) (sm.get(s.day) ?? sm.set(s.day, {}).get(s.day)!)[s.src] = s.views;
  return rows.map((r) => ({ ...r, posts: pm.get(r.day) ?? 0, src: sm.get(r.day) ?? {} }));
}
