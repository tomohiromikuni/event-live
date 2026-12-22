import type { Q } from './db';

/**
 * 主催者（株式会社東京DOGS）からの掲載依頼 3件のページを作る（運営者の了承 2026-12・公認ページ）。
 * 書いてあることは依頼の内容だけ。会場の位置は地図データの公園・広場の範囲の中（手で決めた＝自動で動かさない）。
 * 公式サイトは3会場共通のため、名前に会場を入れて区別する。
 */
const SITE = 'https://tokyo-dogs.com/london-dog-festival/';
const EVENTS = [
  { slug: 'london-dog-festa-matsubushi', name: 'ロンドンドッグフェスタ in まつぶし緑の丘マルシンパーク', pref: '埼玉県', city: '松伏町', venue: 'まつぶし緑の丘マルシンパーク', address: '埼玉県北葛飾郡松伏町大川戸2606-1',
    start: '2026-12-26', end: '2026-12-27', time: '各日 10:00〜16:00', organizer: '株式会社東京DOGS', src: 'https://www.instagram.com/p/Del-RGTNoPU/', lat: 35.946679, lng: 139.809943 },
  { slug: 'london-dog-festa-sagamihara', name: 'ロンドンドッグフェスタ in 相模原公園', pref: '神奈川県', city: '相模原市', venue: '県立相模原公園 芝生広場', address: '神奈川県相模原市南区下溝3277',
    start: '2027-01-09', end: '2027-01-10', time: '', organizer: '株式会社東京DOGS', src: 'https://www.instagram.com/p/DcZ2qJSOacv/', lat: 35.531286, lng: 139.387663 },
  { slug: 'london-dog-festa-akebonoyama', name: 'ロンドンドッグフェスタ in あけぼの山農業公園', pref: '千葉県', city: '柏市', venue: 'あけぼの山農業公園 ふるさと広場', address: '千葉県柏市布施2005-2',
    start: '2027-01-30', end: '2027-01-31', time: '各日 10:00〜15:00', organizer: 'あけぼの山農業公園（共催：株式会社東京DOGS）', src: 'https://akebonoyama-nougyoukouen.jp/event/event-5527/', lat: 35.895433, lng: 140.00606 },
];

export async function addLondonDog(q: Q) {
  const [genre] = await q<{ id: number }>("SELECT id FROM genres WHERE slug = 'marche'");
  if (!genre) return; // まだ何も入っていない新しいデータベース
  const { enableSimpleMode } = await import('./simple');
  const now = Date.now();
  for (const e of EVENTS) {
    const [row] = await q<{ id: number }>(`INSERT INTO events (slug, name, genre_id, prefecture, city, venue_name, address, start_date, end_date, time_text, summary, organizer,
        official_url, source_url, source_checked_at, ticket_info, lat, lng, loc_src, loc_at, official, published, is_sample, created_at, updated_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'愛犬と一緒に来場できるドッグマルシェです。',$11,$12,$13,'2026-12-22','入場無料',$14,$15,'manual',$16,1,1,0,$16,$16)
      ON CONFLICT (slug) DO NOTHING RETURNING id`,
      [e.slug, e.name, genre.id, e.pref, e.city, e.venue, e.address, e.start, e.end, e.time, e.organizer, SITE, e.src, e.lat, e.lng, now]);
    if (row) await enableSimpleMode(q, row.id); // 会場マップは定期実行で自動で作る
  }
}
