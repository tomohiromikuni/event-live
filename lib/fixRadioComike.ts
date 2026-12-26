import type { Q } from './db';
import { composePost } from './share';
import { todayJST } from './dates';

/**
 * RADIO CRAZY とコミックマーケット109 の X の下書き（運営者の依頼 2026-12-26「X で出して」）と、2つのページの間違いの手直し。
 * すでに「投稿済み」のものには触らない。
 */
export async function fixRadioComike(q: Q) {
  const now = Date.now(), today = todayJST(), base = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.evenow.jp';
  // 来場者向けではないもの（VIP用・チケット売り場）と、名前だけで9km離れた所に置かれたトイレを外す（来場者の投稿があるものは残す）
  await q(`DELETE FROM spots s USING events e WHERE e.id = s.event_id AND s.source = 'official_temp' AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.spot_id = s.id)
    AND ((e.slug = 'ev-mwycktywald' AND s.name IN ('VIP駐車', 'シャトルバスチケット販売所')) OR (e.slug = 'ev-my2m3b9xjfd' AND s.name = 'Restroom'))`);
  // 「東京駅 丸の内南口」が会場の近く（別の場所）に置かれていた
  await q(`UPDATE spots s SET generic = 1, lat = 0, lng = 0, note = regexp_replace(s.note, '位置は[^・]*', '地図の位置は未確認') FROM events e
    WHERE e.id = s.event_id AND e.slug = 'ev-my2m3b9xjfd' AND s.source = 'official_temp' AND s.name LIKE '東京駅%'`);
  // 全角の「１０９」のあとに年が付き、検索結果で「１０９2026」と読みにくかった。「コミケ」でも探せるように
  await q(`UPDATE events SET name = 'コミックマーケット109（コミケ）', updated_at = $1 WHERE slug = 'ev-my2m3b9xjfd' AND name = 'コミックマーケット１０９'`, [now]);
  const posts: { slug: string; until: string; kind: 'today' | 'new'; lines: string[]; tags: string[] }[] = [
    { slug: 'ev-mwycktywald', until: '2026-12-28', kind: 'today', tags: ['#イベナウ', '#RADIOCRAZY', '#インテックス大阪'],
      lines: ['【FM802 RADIO CRAZY 2026】', '12/28まで、インテックス大阪で開催。', '公式は公共交通機関での来場を案内しています。', '会場まわりのトイレ・駐車場の地図と、来場者の「今」が見られます。'] },
    { slug: 'ev-my2m3b9xjfd', until: '2026-12-31', kind: 'new', tags: ['#イベナウ', '#コミケ', '#C109'],
      lines: ['【コミックマーケット109】', '12/29〜31・東京ビッグサイト', '会場に駐車場はなく、車・バイク・自転車での来場はお断りです（公式）。', '周辺のトイレの地図と、来場者の「今」が見られます。'] },
  ];
  for (const p of posts) {
    if (today > p.until) continue;
    const [e] = await q<{ id: number }>('SELECT id FROM events WHERE slug = $1 AND published = 1', [p.slug]);
    if (!e) continue;
    await q(`INSERT INTO sns_posts (event_id, channel, kind, text, dedupe_key, status, snapshot, created_at, updated_at) VALUES ($1, 'x', $2, $3, $4, 'draft', '', $5, $5)
      ON CONFLICT (dedupe_key) DO UPDATE SET text = EXCLUDED.text, status = 'draft', created_at = EXCLUDED.created_at, updated_at = EXCLUDED.updated_at WHERE sns_posts.status IN ('draft', 'canceled')`,
      [e.id, p.kind, composePost(p.lines, `${base}/events/${p.slug}?ref=x_auto`, p.tags, 240), p.kind === 'today' ? `today:${e.id}:${today}` : `new:${e.id}`, now]);
  }
}
