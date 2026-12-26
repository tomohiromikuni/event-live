import type { Q } from './db';

/**
 * 有名な会場の、近い大型の催し（運営者の依頼 2026-12-26「近い大型イベントがあったらだす」）。
 * 日付・時刻は会場の公式サイトのカレンダーで確かめたことだけ（2026-12-26 に確認）。分からない時刻は空欄のまま。
 * 館内のトイレは lib/venueFloorArenas.ts から定期実行が入れる。会場を増やすときは VENUES と EVENTS に1件ずつ足す
 */
type V = { venue: string; pref: string; city: string; address: string; lat: number; lng: number; src: string; parking: string; notice: string; toilet: string };
const VENUES = {
  vantelin: { venue: 'バンテリンドーム ナゴヤ', pref: '愛知県', city: '名古屋市東区', address: '愛知県名古屋市東区大幸南1-1-1', lat: 35.185955, lng: 136.947395, src: 'https://www.nagoya-dome.co.jp/',
    parking: '駐車場に入れる時間は催しごとにちがいます。会場の公式サイトのカレンダーでご確認ください。最寄りの駅はナゴヤドーム前矢田駅。', notice: '',
    toilet: '館内のトイレは2階・3階・4階（プライム席の階）・5階。ゲートの外では、2階の2ゲート前・東チケット売場横・8ゲート前にもあります。多目的トイレにはベビーベッドがあります（公式）。' },
  karena: { venue: 'Kアリーナ横浜', pref: '神奈川県', city: '横浜市西区', address: '神奈川県横浜市西区みなとみらい6-2-14', lat: 35.46444, lng: 139.63056, src: 'https://k-arena.com/schedule/',
    parking: '公演の日、会場のミュージックテラス駐車場P1は予約した車だけが使えます（予約なしでは使えません・公式）。', notice: '公演の日の駐車場は予約した車だけ（予約なしでは使えません）',
    toilet: '館内のトイレは1階・3階・4階・7階（5階は多目的トイレだけ）。公式の案内では、4階の左右がいちばん個室の多い所です。男女の分け方は公演ごとに変わることがあります。' },
  yokoari: { venue: '横浜アリーナ', pref: '神奈川県', city: '横浜市港北区', address: '神奈川県横浜市港北区新横浜3-10', lat: 35.51227, lng: 139.62019, src: 'https://www.yokohama-arena.co.jp/event/',
    parking: '会場に来場者用の駐車場・駐輪場はありません。周辺の有料駐車場は、催しの日は混み合います（公式）。', notice: '会場に来場者用の駐車場はありません',
    toilet: '館内のトイレは、1階の西・南、2階と3階の四すみにあります。車いす対応は1階と2階の合計4か所（公式）。' },
  osakajo: { venue: '大阪城ホール', pref: '大阪府', city: '大阪市中央区', address: '大阪府大阪市中央区大阪城3-1', lat: 34.68944, lng: 135.52972, src: 'https://www.osaka-johall.com/event/',
    parking: '会場に駐車場はありません。大阪城公園の中は車で入れないので、周辺の有料駐車場へ。催しの日はとても混み合います（公式）。', notice: '会場に駐車場はありません',
    toilet: '館内のトイレは、ほとんどが1階（アリーナの入口1〜6の間）。2階は07・08番の扉の近く（女子）と、13番の扉の近く（多目的）です。' },
  ajinomoto: { venue: '味の素スタジアム', pref: '東京都', city: '調布市', address: '東京都調布市西町376-3', lat: 35.664185, lng: 139.52708, src: 'https://www.ajinomotostadium.com/schedule/',
    parking: '大型コンサートなどの日は、会場の駐車場は使えません（公式）。', notice: '会場の駐車場は使えません',
    toilet: '館内のトイレは、コンコースのまわりにあります。' },
  bigsight: { venue: '東京ビッグサイト', pref: '東京都', city: '江東区', address: '東京都江東区有明3-11-1', lat: 35.629763, lng: 139.793982, src: 'https://www.bigsight.jp/visitor/',
    parking: '会場には駐車場（P1〜P3）がありますが、催しの日に使えるかは未確認です。会場の公式サイトでご確認ください。', notice: '',
    toilet: '館内のトイレは、東・西・南の各展示棟と会議棟にあります。催しで使っていないホールのトイレは使えないことがあります。' },
  // PayPayドームは規約に差し止めが書かれているので館内図は作らず、まわりの駐車場・トイレだけ（運営者の依頼 2026-12-26）
  paypay: { venue: 'みずほPayPayドーム福岡', pref: '福岡県', city: '福岡市中央区', address: '福岡県福岡市中央区地行浜2-2-2', lat: 33.59528, lng: 130.36222, src: 'https://www.softbankhawks.co.jp/stadium/event_schedule/2027/',
    parking: '会場の駐車場は約1,700台。土日祝のコンサートの日は、開場してすぐ満車になり入れないことがあります。コンサートの日の予約は受け付けていません。公式は地下鉄・臨時バスをすすめています。となりの商業施設の駐車場は使えません（公式）。', notice: '会場の駐車場はすぐ満車になる見込み（予約なし・公式は地下鉄や臨時バスをすすめています）', toilet: '' },
} satisfies Record<string, V>;
type E = { v: keyof typeof VENUES; slug: string; /** 同じ催しがもうあるかを見る言葉 */ like: string; name: string; what: string; from: string; to: string; time: string; genre?: 'sports' | 'music'; url?: string; parking?: string; notice?: string };
const EVENTS: E[] = [
  { v: 'vantelin', slug: 'rizin-vantelin-dome', like: 'RIZIN', name: '超RIZIN.6 大晦日（バンテリンドーム ナゴヤ）', what: '超RIZIN.6', genre: 'sports', from: '2026-12-31', to: '2026-12-31', time: '11:00開場・13:00開始', url: 'https://www.nagoya-dome.co.jp/newstopics/event/2026/12/26-2176.php',
    parking: '会場の駐車場は8:00から入れます。入れるのは20:00まで。公式は電車・バスをすすめています。最寄りの駅はナゴヤドーム前矢田駅。', notice: '駐車場に入れるのは 8:00〜20:00（公式は電車・バスをすすめています）' },
  { v: 'vantelin', slug: 'bruno-mars-vantelin-dome', like: 'Bruno Mars|ブルーノ', name: 'ブルーノ・マーズ バンテリンドーム公演', what: 'Bruno Mars – The Romantic Tour の名古屋公演', from: '2027-01-04', to: '2027-01-05', time: '両日とも 16:00開場・18:00開演', url: 'https://www.nagoya-dome.co.jp/newstopics/event/2026/12/26-2175.php',
    parking: '会場の駐車場は11:00から入れます。入れるのは19:00まで。最寄りの駅はナゴヤドーム前矢田駅。', notice: '駐車場に入れるのは 11:00〜19:00' },
  { v: 'vantelin', slug: 'number-i-vantelin-dome', like: 'Number_i', name: 'Number_i バンテリンドーム公演', what: 'Number_i LIVE TOUR No.III の名古屋公演', from: '2027-01-09', to: '2027-01-11', time: '1/9 15:00開場・17:00開演、1/10 10:30開場・12:30開演／17:00開場・19:00開演、1/11 15:00開場・17:00開演',
    parking: '会場の駐車場：1/9は11:00〜18:00、1/10は8:00〜20:00、1/11は12:00〜18:00の間に入れます（公式）。最寄りの駅はナゴヤドーム前矢田駅。', notice: '駐車場に入れるのは 1/9 11:00〜18:00、1/10 8:00〜20:00、1/11 12:00〜18:00' },
  { v: 'vantelin', slug: 'wannyan-dome', like: 'わんにゃんドーム', name: 'わんにゃんドーム2027', what: 'わんにゃんドーム2027', from: '2027-02-13', to: '2027-02-14', time: '両日とも 10:00〜17:00（最終入場16:30）' },
  { v: 'vantelin', slug: 'txt-vantelin-dome', like: 'TOMORROW X TOGETHER', name: 'TOMORROW X TOGETHER バンテリンドーム公演', what: 'TOMORROW X TOGETHER WORLD TOUR ＜ACT : TOMORROW＞ IN JAPAN の名古屋公演', from: '2027-02-20', to: '2027-02-21', time: '両日とも 15:00開場・17:00開演' },
  { v: 'vantelin', slug: 'equal-love-vantelin-dome', like: '＝LOVE|=LOVE', name: '＝LOVE バンテリンドーム公演', what: '＝LOVE の名古屋公演', from: '2027-02-24', to: '2027-02-25', time: '両日とも 16:00開場・18:00開演' },
  { v: 'karena', slug: 'fukuyama-k-arena', like: '福山', name: '福山雅治 冬の大感謝祭（Kアリーナ横浜）', what: '福山☆冬の大感謝祭 其の二十四', from: '2026-12-26', to: '2026-12-31', time: '12/26・27・29・31 各日 14:30開場・16:00開演（12/28は休演日・12/30は休演日）' },
  { v: 'karena', slug: 'hololive-k-arena', like: 'hololive', name: 'hololive RECORDS MUSIC STAGE（Kアリーナ横浜）', what: 'hololive RECORDS MUSIC STAGE', from: '2027-01-09', to: '2027-01-10', time: '両日とも 17:00開場・18:30開演' },
  { v: 'karena', slug: 'jeonghan-joshua-k-arena', like: 'JEONGHAN', name: 'JEONGHAN X JOSHUA Kアリーナ横浜公演', what: 'JEONGHAN X JOSHUA の横浜公演', from: '2027-01-13', to: '2027-01-14', time: '' },
  { v: 'karena', slug: 'super-beaver-k-arena', like: 'SUPER BEAVER', name: 'SUPER BEAVER Kアリーナ横浜公演', what: 'SUPER BEAVER の横浜公演', from: '2027-01-16', to: '2027-01-17', time: '' },
  { v: 'karena', slug: 'starish-k-arena', like: 'ST☆RISH', name: 'ST☆RISH Kアリーナ横浜公演', what: 'ST☆RISH の横浜公演', from: '2027-01-23', to: '2027-01-24', time: '' },
  { v: 'karena', slug: 'inaba-k-arena', like: '稲葉浩志', name: '稲葉浩志 Kアリーナ横浜公演', what: '稲葉浩志の横浜公演', from: '2027-01-28', to: '2027-01-31', time: '1/28・30・31（1/29は休演日）' },
  { v: 'karena', slug: 'kawaii-lab-k-arena', like: 'KAWAII LAB', name: 'KAWAII LAB.（Kアリーナ横浜）', what: 'KAWAII LAB. の横浜公演', from: '2027-02-13', to: '2027-02-14', time: '' },
  { v: 'karena', slug: 'mrs-green-apple-k-arena', like: 'Mrs. GREEN APPLE', name: 'Mrs. GREEN APPLE Kアリーナ横浜公演', what: 'Mrs. GREEN APPLE の横浜公演', from: '2027-02-20', to: '2027-03-17', time: '2/20・21・27・28、3/6・7・10・11・16・17。土日 16:30開場・18:00開演、平日 17:30開場・19:00開演' },
  { v: 'yokoari', slug: 'travis-japan-yokohama-arena', like: 'Travis Japan', name: 'Travis Japan 横浜アリーナ公演', what: 'Travis Japan の横浜公演', from: '2027-01-04', to: '2027-01-07', time: '' },
  { v: 'yokoari', slug: 'yokohama-hatachi', like: '二十歳の市民', name: '横浜市 二十歳の市民を祝うつどい（横浜アリーナ）', what: '横浜市の「二十歳の市民を祝うつどい」', from: '2027-01-11', to: '2027-01-11', time: '9:30開場／13:30開場の2回', genre: 'sports' },
  { v: 'yokoari', slug: 'milk-yokohama-arena', like: 'M!LK', name: 'M!LK 横浜アリーナ公演', what: 'M!LK の横浜公演', from: '2027-01-15', to: '2027-01-17', time: '' },
  { v: 'yokoari', slug: 'choeiyusai-yokohama-arena', like: '超英雄祭', name: '超英雄祭（横浜アリーナ）', what: '超英雄祭', from: '2027-01-20', to: '2027-01-21', time: '' },
  { v: 'yokoari', slug: 'misia-yokohama-arena', like: 'MISIA', name: 'MISIA 横浜アリーナ公演', what: 'MISIA の横浜公演', from: '2027-02-06', to: '2027-02-07', time: '' },
  { v: 'yokoari', slug: 'momoclo-yokohama-arena', like: 'ももいろクローバー|ももクロ', name: 'ももいろクローバーZ 横浜アリーナ公演', what: 'ももいろクローバーZ の横浜公演', from: '2027-02-13', to: '2027-02-14', time: '' },
  { v: 'yokoari', slug: 'glay-yokohama-arena', like: 'GLAY', name: 'GLAY 横浜アリーナ公演', what: 'GLAY の横浜公演', from: '2027-02-20', to: '2027-02-21', time: '' },
  { v: 'yokoari', slug: 'spitz-yokohama-arena', like: 'スピッツ|SPITZ', name: 'スピッツ 横浜アリーナ公演', what: 'スピッツの横浜公演', from: '2027-03-06', to: '2027-03-07', time: '' },
  { v: 'yokoari', slug: 'hana-yokohama-arena', like: '^HANA ', name: 'HANA 横浜アリーナ公演', what: 'HANA の横浜公演', from: '2027-03-20', to: '2027-03-21', time: '' },
  { v: 'osakajo', slug: 'alfee-osakajo-hall', like: 'ALFEE', name: 'THE ALFEE 大阪城ホール公演', what: 'THE ALFEE の大阪公演', from: '2026-12-29', to: '2026-12-29', time: '16:00開場・17:00開演' },
  { v: 'osakajo', slug: 'aiko-countdown-osakajo-hall', like: 'aiko', name: 'aiko 大晦日ライブ（大阪城ホール）', what: 'aiko の大晦日のライブ', from: '2026-12-31', to: '2026-12-31', time: '20:30開場・22:00開演' },
  { v: 'osakajo', slug: 'kansai-junior-osakajo-hall', like: '関西ジュニア', name: '関西ジュニア 大阪城ホール公演', what: '関西ジュニアの大阪公演', from: '2027-01-03', to: '2027-01-05', time: '1/3 17:30開演、1/4・5 12:30開演／17:00開演' },
  { v: 'osakajo', slug: 'live-sdd-osakajo-hall', like: 'LIVE SDD', name: 'LIVE SDD（大阪城ホール）', what: 'LIVE SDD', from: '2027-01-10', to: '2027-01-11', time: '両日とも 15:00開場・16:00開演' },
  { v: 'osakajo', slug: 'misia-osakajo-hall', like: 'MISIA', name: 'MISIA 大阪城ホール公演', what: 'MISIA の大阪公演', from: '2027-03-13', to: '2027-03-14', time: '' },
  { v: 'osakajo', slug: 'sakurazaka46-osakajo-hall', like: '櫻坂', name: '櫻坂46 大阪城ホール公演', what: '櫻坂46 の大阪公演', from: '2027-03-20', to: '2027-03-21', time: '' },
  { v: 'ajinomoto', slug: 'ketsumeishi-ajinomoto-stadium', like: 'ケツメイシ', name: 'ケツメイシ 味の素スタジアム公演', what: 'ケツメイシの味の素スタジアム公演', from: '2027-04-17', to: '2027-04-18', time: '' },
  { v: 'bigsight', slug: 'haru-comic-city', like: 'HARU COMIC|COMIC CITY', name: 'HARU COMIC CITY 東京（東京ビッグサイト）', what: '同人誌即売会 HARU COMIC CITY', from: '2027-03-21', to: '2027-03-21', time: '' },
  { v: 'paypay', slug: 'tomica-paypay-dome', like: 'トミカ博', name: 'トミカ博 in FUKUOKA（みずほPayPayドーム福岡）', what: 'トミカ博 in FUKUOKA', from: '2027-01-01', to: '2027-01-04', time: '1/1〜3 9:00〜17:00（最終入場16:30）、1/4 9:00〜15:00（最終入場14:30）', genre: 'sports' },
  { v: 'paypay', slug: 'number-i-paypay-dome', like: 'Number_i', name: 'Number_i みずほPayPayドーム公演', what: 'Number_i LIVE TOUR No.III の福岡公演', from: '2027-01-16', to: '2027-01-17', time: '両日とも 17:00開演' },
  { v: 'paypay', slug: 'bruno-mars-paypay-dome', like: 'Bruno Mars|ブルーノ', name: 'ブルーノ・マーズ みずほPayPayドーム公演', what: 'Bruno Mars – The Romantic Tour の福岡公演', from: '2027-01-23', to: '2027-01-24', time: '1/23 15:00開場・17:00開演、1/24 14:30開場・16:30開演' },
  { v: 'paypay', slug: 'fukuoka-music-fes', like: 'FUKUOKA MUSIC FES|福フェス', name: 'FUKUOKA MUSIC FES.（みずほPayPayドーム福岡）', what: 'FUKUOKA MUSIC FES.2027', from: '2027-01-30', to: '2027-01-31', time: '両日とも 9:00開場・10:20開演・20:20終演予定' },
  { v: 'paypay', slug: 'enhypen-paypay-dome', like: 'ENHYPEN', name: 'ENHYPEN みずほPayPayドーム公演', what: 'ENHYPEN の福岡公演', from: '2027-02-06', to: '2027-02-07', time: '2/6 15:00開場・17:00開演、2/7 14:00開場・16:00開演' },
  { v: 'paypay', slug: 'befirst-paypay-dome', like: 'BE:FIRST', name: 'BE:FIRST みずほPayPayドーム公演', what: 'BE:FIRST の福岡公演', from: '2027-02-13', to: '2027-02-14', time: '両日とも 15:00開場・17:00開演' },
  { v: 'paypay', slug: 'sixtones-paypay-dome', like: 'SixTONES', name: 'SixTONES みずほPayPayドーム公演', what: 'SixTONES の福岡公演', from: '2027-02-20', to: '2027-02-21', time: '2/20 18:00開演、2/21 17:00開演' },
  { v: 'paypay', slug: 'anisama-fukuoka', like: 'ANISAMA|アニサマ', name: 'ANISAMA FUKUOKA（みずほPayPayドーム福岡）', what: 'アニソンのライブ ANISAMA FUKUOKA 2027', from: '2027-03-13', to: '2027-03-14', time: '' },
  { v: 'paypay', slug: 'mrchildren-paypay-dome', like: 'Mr.Children|ミスチル', name: 'Mr.Children みずほPayPayドーム公演', what: 'Mr.Children の福岡公演', from: '2027-04-24', to: '2027-04-25', time: '4/24 15:00開場・17:00開演、4/25 14:00開場・16:00開演' },
];

export async function addArenas2027(q: Q, only?: keyof typeof VENUES) {
  const now = Date.now();
  const genres = new Map((await q<{ id: number; slug: string }>("SELECT id, slug FROM genres WHERE slug IN ('music', 'sports')")).map((g) => [g.slug, g.id]));
  if (genres.size < 2) return; // まだ何も入っていない新しいデータベース
  const { enableSimpleMode } = await import('./simple');
  for (const e of EVENTS) {
    if (only && e.v !== only) continue;
    const v: V = VENUES[e.v];
    // 自動収集ですでに公開していれば作らない（同じ催しのページを2つにしない）
    const [same] = await q('SELECT id FROM events WHERE prefecture = $4 AND name ~* $1 AND start_date <= $3 AND end_date >= $2 AND is_sample = 0 AND published = 1', [e.like, e.from, e.to, v.pref]);
    if (same) continue;
    const summary = `${e.what}（${v.venue}）の、館内のトイレと、まわりの駐車場の状況のページです。`, notice = e.notice ?? v.notice;
    const [row] = await q<{ id: number }>(`INSERT INTO events (slug, name, genre_id, prefecture, city, venue_name, address, start_date, end_date, time_text, summary, organizer, official_url, source_url, source_checked_at,
        parking_info, shuttle_info, traffic_info, toilet_info, crowd_info, ticket_info, notice, notice_src, notice_at, lat, lng, loc_src, loc_at, recurring, special, published, is_sample, created_at, updated_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'',$12,$13,'2026-12-26',$14,'','',$15,'','',$16,$17,$18,$19,$20,'manual',$21,0,1,1,0,$21,$21)
      ON CONFLICT (slug) DO NOTHING RETURNING id`, [e.slug, e.name, genres.get(e.genre ?? 'music')!, v.pref, v.city, v.venue, v.address, e.from, e.to, e.time, summary, e.url ?? v.src, e.url ?? v.src, e.parking ?? v.parking, v.toilet,
      notice, notice ? e.url ?? v.src : '', now, v.lat, v.lng, now]);
    if (row) await enableSimpleMode(q, row.id); // 地図・まわりの駐車場・館内のトイレは定期実行が入れる（0円）
  }
}
