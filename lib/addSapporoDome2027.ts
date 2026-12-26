import type { Q } from './db';

/**
 * 札幌ドーム（大和ハウス プレミストドーム）の 2027年1〜3月の大きな催し5つ（運営者の依頼 2026-12-26「数万規模のスポーツ・ライブも拾いたい」「札幌ドームを作る」）。
 * 書いてあるのは会場の公式サイトのスケジュール・シャトルバスのお知らせ（2026-12-26 に確認）で確かめたことだけ。駐車場が「未定」のものは未定と書く。
 * 館内のトイレは lib/venueFloorSapporo.ts から定期実行が入れる（会場名に「プレミストドーム」が要る）
 */
const SITE = 'https://www.sapporo-dome.co.jp';
type E = { slug: string; like: string; genre: 'music' | 'sports'; name: string; from: string; to: string; time: string; summary: string; org: string; url: string; parking: string; shuttle?: string; notice?: string; src?: string; recurring?: 1 };
const FUKUZUMI = '最寄りの駅は地下鉄東豊線「福住駅」、3番出口から徒歩約10分（公式）。';
const EVENTS: E[] = [
  { slug: 'bruno-mars-sapporo-dome', like: 'Bruno Mars|ブルーノ・マーズ', genre: 'music', name: 'ブルーノ・マーズ 札幌ドーム公演', from: '2027-01-10', to: '2027-01-11', time: '両日とも 14:00開場・16:00開演',
    summary: 'Bruno Mars – The Romantic Tour in Japan の札幌公演（大和ハウス プレミストドーム）の、館内のトイレ・シャトルバス・駐車場の状況のページです。', org: '', url: 'https://www.livenationhip.co.jp/all-events/bruno-mars-tickets-ae147754',
    parking: `会場の駐車場は、両日とも営業しません（公式）。${FUKUZUMI}`,
    shuttle: '真駒内駅（地下鉄南北線）から：行き13:00〜15:00・約25分。南郷18丁目駅（地下鉄東西線）から：行き13:00〜15:30・約15分。帰りは終演後から、満員になりしだい発車。大人500円・小学生250円・予約なし（乗れる人数に限りあり）。',
    notice: '会場の駐車場は営業しません（両日）／真駒内駅・南郷18丁目駅からシャトルバスが出ます', src: `${SITE}/information/2026/12/21/28099/` },
  { slug: 'apex-algs-sapporo-dome', like: 'APEX|ALGS', genre: 'sports', name: 'APEX ALGS 札幌ドーム', from: '2027-01-28', to: '2027-01-31', time: '1/28・29 13:00開始、1/30 10:00開始、1/31 14:15開始',
    summary: 'APEX LEGENDS GLOBAL SERIES YEAR 6 CHAMPIONSHIP（大和ハウス プレミストドーム）の、館内のトイレ・駐車場の状況のページです。', org: '', url: 'https://algs.ea.com/en/',
    parking: `会場の駐車場：1日1台 普通車1,000円・大型車2,000円。当日払い・現金だけ、予約はできません（公式）。${FUKUZUMI}` },
  { slug: 'sapporo-fuyumatsuri-dome', like: 'さっぽろ冬まつり|スノースポーツパーク', genre: 'sports', name: 'さっぽろ冬まつり・スノースポーツパーク（札幌ドーム）', from: '2027-02-12', to: '2027-02-14', time: '冬まつり：2/12 11:00〜20:00、2/13 10:00〜19:00、2/14 10:00〜18:00。スノースポーツパーク：3日とも 10:00〜16:00',
    summary: '大和ハウス プレミストドームで同じ3日間に開かれる「ぴあPresents さっぽろ冬まつり」と「JALさっぽろスノースポーツパーク2027」の、館内のトイレ・駐車場の状況のページです。', org: 'さっぽろ冬まつり事務局／さっぽろスノースポーツパーク実行委員会', url: 'https://www.winterfes.com/',
    parking: `会場の駐車場の営業は未定です（公式・12/26 時点）。${FUKUZUMI}`, recurring: 1 },
  { slug: 'sixtones-sapporo-dome', like: 'SixTONES', genre: 'music', name: 'SixTONES 札幌ドーム公演', from: '2027-03-06', to: '2027-03-07', time: '3/6 18:00開演、3/7 15:00開演',
    summary: 'SixTONES「1’MM AHEAD」の札幌公演（大和ハウス プレミストドーム）の、館内のトイレ・駐車場の状況のページです。', org: '', url: `${SITE}/schedule/detail/?date=20270306`,
    parking: `会場の駐車場の案内は、まだ出ていません（12/26 時点）。${FUKUZUMI}` },
  { slug: 'bts-sapporo-dome', like: 'BTS', genre: 'music', name: 'BTS 札幌ドーム公演', from: '2027-03-27', to: '2027-03-28', time: '3/27 15:00開場・17:00開演、3/28 14:00開場・16:00開演',
    summary: 'BTS WORLD TOUR ‘ARIRANG’ IN JAPAN の札幌公演（大和ハウス プレミストドーム）の、館内のトイレ・駐車場の状況のページです。', org: '', url: `${SITE}/schedule/detail/?date=20270327`,
    parking: `会場の駐車場の営業は未定です（公式・12/26 時点）。${FUKUZUMI}` },
];
const TOILET = '館内のトイレは、1階・2階・3階・地下2階などにあります。車いす・オストメイト対応、おむつ替えの場所も公式のフロアマップにのっています。';

export async function addSapporoDome2027(q: Q) {
  const now = Date.now();
  const genres = new Map((await q<{ id: number; slug: string }>("SELECT id, slug FROM genres WHERE slug IN ('music', 'sports')")).map((g) => [g.slug, g.id]));
  if (genres.size < 2) return; // まだ何も入っていない新しいデータベース
  const { enableSimpleMode } = await import('./simple');
  for (const e of EVENTS) {
    // 自動収集ですでに公開していれば作らない（同じ催しのページを2つにしない）
    const [same] = await q("SELECT id FROM events WHERE prefecture = '北海道' AND name ~* $1 AND start_date <= $3 AND end_date >= $2 AND is_sample = 0 AND published = 1", [e.like, e.from, e.to]);
    if (same) continue;
    const [row] = await q<{ id: number }>(`INSERT INTO events (slug, name, genre_id, prefecture, city, venue_name, address, start_date, end_date, time_text, summary, organizer, official_url, source_url, source_checked_at,
        parking_info, shuttle_info, traffic_info, toilet_info, notice, notice_src, notice_at, crowd_info, ticket_info, lat, lng, loc_src, loc_at, recurring, special, published, is_sample, created_at, updated_at)
      VALUES ($1,$2,$3,'北海道','札幌市豊平区','大和ハウス プレミストドーム（札幌ドーム）','北海道札幌市豊平区羊ケ丘1番地',$4,$5,$6,$7,$8,$9,$10,'2026-12-26',$11,$12,'',$13,$14,$15,$16,'','',43.01513,141.40972,'manual',$16,$17,1,1,0,$16,$16)
      ON CONFLICT (slug) DO NOTHING RETURNING id`,
      [e.slug, e.name, genres.get(e.genre)!, e.from, e.to, e.time, e.summary, e.org, e.url, `${SITE}/schedule/detail/?date=${e.from.replace(/-/g, '')}`, e.parking, e.shuttle ?? '', TOILET, e.notice ?? '', e.src ?? '', now, e.recurring ?? 0]);
    if (row) await enableSimpleMode(q, row.id); // 地図・まわりのトイレ・館内のトイレは定期実行が入れる（0円）
  }
}
