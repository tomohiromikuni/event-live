import type { Q } from './db';

/**
 * 日産スタジアムの 2027年の大きな催し4つ（運営者の依頼 2026-12-26「日産スタジアムを作る」）。
 * 書いてあるのは会場の公式サイトのカレンダー・駐車場・よくある質問と、ゆずの公式サイトで確かめたことだけ（2026-12-26 に確認）。
 * 館内のトイレは lib/venueFloorNissan.ts から定期実行が入れる
 */
const CAL = 'https://www.nissan-stadium.jp/calendar/detail.php?id=';
const FM = 'https://www.f-marinos.com/';
type E = { slug: string; like: string; genre: 'music' | 'sports'; name: string; from: string; to: string; time: string; summary: string; url: string; src: string };
const about = (s: string) => `${s}（日産スタジアム）の、スタジアムの中のトイレと、まわりの駐車場の状況のページです。`;
const EVENTS: E[] = [
  { slug: 'tricolore-festa-nissan', like: 'トリコロールフェスタ', genre: 'sports', name: 'トリコロールフェスタ2026/27（日産スタジアム）', from: '2027-01-30', to: '2027-01-30', time: '', summary: about('横浜F・マリノス「トリコロールフェスタ2026/27」'), url: 'https://www.f-marinos.com/news/fanclub/10971', src: `${CAL}id6b1f436936e48` },
  { slug: 'marinos-machida-nissan', like: 'マリノス.*町田', genre: 'sports', name: '横浜F・マリノス vs 町田ゼルビア（日産スタジアム）', from: '2027-02-21', to: '2027-02-21', time: '14:00試合開始', summary: about('明治安田J1リーグ 横浜F・マリノス vs FC町田ゼルビア'), url: FM, src: `${CAL}id6b1e52d42cffd` },
  { slug: 'marinos-cerezo-nissan', like: 'マリノス.*セレッソ', genre: 'sports', name: '横浜F・マリノス vs セレッソ大阪（日産スタジアム）', from: '2027-02-27', to: '2027-02-27', time: '15:00試合開始', summary: about('明治安田J1リーグ 横浜F・マリノス vs セレッソ大阪'), url: FM, src: `${CAL}id6b1e532d20a4a` },
  { slug: 'yuzu-nissan-stadium', like: 'ゆず|YUZU', genre: 'music', name: 'ゆず 日産スタジアム公演', from: '2027-05-15', to: '2027-05-16', time: '両日とも 15:00開場・17:00開演（変わることがあります）', summary: about('YUZU 30th ANNIVERSARY STADIUM LIVE 2027'), url: 'https://yuzu-official.com/pages/30_stadiumlive_2027/', src: 'https://yuzu-official.com/pages/30_stadiumlive_2027/' },
];
const PARKING = '新横浜公園の第1・第2・第3駐車場：乗用車2時間400円（超過30分までごとに100円）、第1・第2は7:00〜22:00、第3は7:30〜22:00。予約なし。大きな催しの日は満車で停められないことや、出るまで時間がかかることがあり、公式は電車・バスをすすめています。最寄りは新横浜駅・小机駅。';
const TOILET = 'トイレは4階・5階・6階にあります（7階にはありません）。おむつ交換台は、男性用・女性用ともにすべてのトイレに設置。多目的トイレは4・5階に28か所（公式。場所は会場の案内で）。ゲートを入った所が4階です。';

export async function addNissan2027(q: Q) {
  const now = Date.now();
  const genres = new Map((await q<{ id: number; slug: string }>("SELECT id, slug FROM genres WHERE slug IN ('music', 'sports')")).map((g) => [g.slug, g.id]));
  if (genres.size < 2) return; // まだ何も入っていない新しいデータベース
  const { enableSimpleMode } = await import('./simple');
  for (const e of EVENTS) {
    // 自動収集ですでに公開していれば作らない（同じ催しのページを2つにしない）
    const [same] = await q("SELECT id FROM events WHERE prefecture = '神奈川県' AND name ~* $1 AND start_date <= $3 AND end_date >= $2 AND is_sample = 0 AND published = 1", [e.like, e.from, e.to]);
    if (same) continue;
    const [row] = await q<{ id: number }>(`INSERT INTO events (slug, name, genre_id, prefecture, city, venue_name, address, start_date, end_date, time_text, summary, organizer, official_url, source_url, source_checked_at,
        parking_info, shuttle_info, traffic_info, toilet_info, crowd_info, ticket_info, lat, lng, loc_src, loc_at, recurring, special, published, is_sample, created_at, updated_at)
      VALUES ($1,$2,$3,'神奈川県','横浜市港北区','日産スタジアム','神奈川県横浜市港北区小机町3300',$4,$5,$6,$7,'',$8,$9,'2026-12-26',$10,'','',$11,'','',35.51,139.606386,'manual',$12,0,1,1,0,$12,$12)
      ON CONFLICT (slug) DO NOTHING RETURNING id`, [e.slug, e.name, genres.get(e.genre)!, e.from, e.to, e.time, e.summary, e.url, e.src, PARKING, TOILET, now]);
    if (row) await enableSimpleMode(q, row.id); // 地図・まわりの駐車場・館内のトイレは定期実行が入れる（0円）
  }
}
