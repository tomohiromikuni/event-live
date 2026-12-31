import type { Q } from './db';

/**
 * 同じ公演のページが2つあるときに1つにまとめる（2026-12-31）：列・売り切れの投稿と「知りたい情報」は残すほうへ移し、
 * もう1つは非公開にして（データは残す）、古いURLは残すほうへ転送する。どちらかが無ければ何もしない
 */
export async function mergeEvents(q: Q, from: string, to: string): Promise<boolean> {
  const id = async (slug: string) => (await q<{ id: number }>('SELECT id FROM events WHERE slug = $1', [slug]))[0]?.id;
  const a = await id(from), b = await id(to), now = Date.now();
  if (!a || !b || a === b) return false;
  await q('UPDATE goods_reports SET event_id = $1 WHERE event_id = $2', [b, a]);
  await q('UPDATE wants SET event_id = $1 WHERE event_id = $2', [b, a]);
  // 席からの見え方の表は V146 から（それより前の移行からも呼ばれるので、表があるときだけ）
  if ((await q<{ t: string | null }>("SELECT to_regclass('seat_views')::text AS t"))[0]?.t) await q('UPDATE seat_views SET event_id = $1 WHERE event_id = $2 AND NOT EXISTS (SELECT 1 FROM seat_views x WHERE x.event_id = $1 AND x.day = seat_views.day AND x.client_id = seat_views.client_id)', [b, a]);
  await q("UPDATE sns_posts SET status = 'canceled', updated_at = $1 WHERE event_id = $2 AND status = 'draft'", [now, a]);
  // auto_published = 0：自動の公開の見直しで、もう一度公開に戻らないように
  await q('UPDATE events SET published = 0, auto_published = 0, slug = $1, updated_at = $2 WHERE id = $3', [`${from}-merged`, now, a]);
  await q('UPDATE slug_redirects SET event_id = $1 WHERE event_id = $2', [b, a]);
  await q('INSERT INTO slug_redirects (old_slug, event_id, created_at) VALUES ($1, $2, $3) ON CONFLICT (old_slug) DO UPDATE SET event_id = $2', [from, b, now]);
  return true;
}
