import type { Q } from './db';

/**
 * 鎌倉・鶴岡八幡宮の「大祓・古神札焼納祭・除夜祭」に、京都の八坂神社の公式サイト・主催者・時刻・トイレが混ざっていたのを直す（運営者の了承 2026-12）。
 * 正しい公式サイトから読み直せるよう、前に読んだ記録も戻す。来場者の投稿があるトイレは残す。
 */
export async function fixHachimangu(q: Q) {
  const rows = await q<{ id: number }>("SELECT id FROM events WHERE slug = 'ev-mx5g98d89m9' AND official_url LIKE '%yasaka-jinja.or.jp%'");
  for (const { id } of rows) {
    await q("DELETE FROM spots s WHERE s.event_id = $1 AND s.name = '公衆トイレ' AND s.src_url LIKE '%yasaka-jinja.or.jp%' AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.spot_id = s.id)", [id]);
    await q("UPDATE spots SET src_url = '' WHERE event_id = $1 AND src_url LIKE '%yasaka-jinja.or.jp%'", [id]);
    await q(`UPDATE events SET official_url = 'https://www.hachimangu.or.jp/', organizer = CASE WHEN organizer = '八坂神社' THEN '鶴岡八幡宮' ELSE organizer END,
      time_text = CASE WHEN time_text LIKE '19:00%' THEN '' ELSE time_text END, official_x = '', official_x_at = 0,
      temp_at = 0, temp_hash = '', enrich_at = 0, enrich_hash = '', guide_at = 0, guide_hash = '', guide_src_at = 0, updated_at = $1 WHERE id = $2`, [Date.now(), id]);
  }
}
