import type { Q } from './db';
import { withVenueName } from './eventName';

/**
 * 参拝者の多い寺社の「初詣」のページを作る（2026-12・運営者の依頼「年末年始を早く公開して」）。
 * 自動収集では、公式サイトに「開催日」の形で書かれていないため、いちばん検索される名所ほど見つからなかった。
 * 書くのは確かなことだけ：日程は三が日（公式サイトに今年の交通規制が大晦日からと書かれている所だけ12/31から）、位置・住所・公式サイト。
 * 開門時間・駐車場・交通規制は、このあと定期実行が公式サイトから読み取る（書かれていなければ「未確認」のまま）。
 */
const E31 = '2026-12-31', D1 = '2027-01-01', D3 = '2027-01-03';
type P = [slug: string, pref: string, city: string, venue: string, address: string, lat: number, lng: number, official: string, source?: string, start?: string, traffic?: string];
const PLACES: P[] = [
  ['kawasaki-daishi', '神奈川県', '川崎市', '川崎大師', '神奈川県川崎市川崎区大師町4-48', 35.5347, 139.7295, 'https://www.kawasakidaishi.com/', '', E31, '12月31日〜1月3日は初詣の交通規制があります（公式サイトの案内）。時間・区間は公式の案内図でご確認ください。'],
  ['sensoji', '東京都', '台東区', '浅草寺', '東京都台東区浅草2-3-1', 35.7148, 139.7967, 'https://www.senso-ji.jp/'],
  ['fushimi-inari', '京都府', '京都市', '伏見稲荷大社', '京都府京都市伏見区深草薮之内町68', 34.9671, 135.7727, 'https://inari.jp/', 'https://inari.jp/access/'],
  ['sumiyoshi-taisha', '大阪府', '大阪市', '住吉大社', '大阪府大阪市住吉区住吉2-9-89', 34.6124, 135.4930, 'https://sumiyoshitaisha.net/', 'https://sumiyoshitaisha.net/newyear/'],
  ['dazaifu-tenmangu', '福岡県', '太宰府市', '太宰府天満宮', '福岡県太宰府市宰府4-7-1', 33.5215, 130.5349, 'https://www.dazaifutenmangu.or.jp/', 'https://www.dazaifutenmangu.or.jp/shogatsu', E31, '初詣の期間（12月31日夜〜1月3日）は臨時の交通規制があります。区間・時間は公式の「初詣交通案内図」でご確認ください。'],
  ['tsurugaoka-hachimangu', '神奈川県', '鎌倉市', '鶴岡八幡宮', '神奈川県鎌倉市雪ノ下2-1-31', 35.3261, 139.5564, 'https://www.hachimangu.or.jp/'],
  ['hikawa-omiya', '埼玉県', 'さいたま市', '武蔵一宮 氷川神社', '埼玉県さいたま市大宮区高鼻町1-407', 35.9168, 139.6296, 'https://musashiichinomiya-hikawa.or.jp/'],
  ['atsuta-jingu', '愛知県', '名古屋市', '熱田神宮', '愛知県名古屋市熱田区神宮1-1-1', 35.1275, 136.9086, 'https://www.atsutajingu.or.jp/', 'https://www.atsutajingu.or.jp/jingu/access/'],
  ['ikuta-jinja', '兵庫県', '神戸市', '生田神社', '兵庫県神戸市中央区下山手通1-2-1', 34.6950, 135.1907, 'https://ikutajinja.or.jp/'],
  ['nishinomiya-jinja', '兵庫県', '西宮市', '西宮神社', '兵庫県西宮市社家町1-17', 34.7357, 135.3346, 'https://nishinomiya-ebisu.com/', 'https://nishinomiya-ebisu.com/access/'],
  ['kasuga-taisha', '奈良県', '奈良市', '春日大社', '奈良県奈良市春日野町160', 34.6814, 135.8484, 'https://www.kasugataisha.or.jp/'],
  ['omiwa-jinja', '奈良県', '桜井市', '大神神社', '奈良県桜井市三輪1422', 34.5287, 135.8529, 'https://oomiwa.or.jp/', 'https://oomiwa.or.jp/news/traffic-restrictions_2026/', E31, '大晦日から1月5日まで交通規制があります（公式サイトの案内）。時間・区間は公式の案内でご確認ください。'],
  ['izumo-taisha', '島根県', '出雲市', '出雲大社', '島根県出雲市大社町杵築東195', 35.4020, 132.6855, 'https://izumooyashiro.or.jp/'],
  ['itsukushima-jinja', '広島県', '廿日市市', '厳島神社', '広島県廿日市市宮島町1-1', 34.2960, 132.3198, 'https://www.itsukushimajinja.jp/'],
  ['usa-jingu', '大分県', '宇佐市', '宇佐神宮', '大分県宇佐市南宇佐2859', 33.5234, 131.3778, 'http://www.usajinguu.com/', 'http://www.usajinguu.com/news/7729/', E31, '12月31日23時〜1月4日17時、周辺の道路で初詣の交通規制があります（公式サイトの案内）。'],
  ['hakozakigu', '福岡県', '福岡市', '筥崎宮', '福岡県福岡市東区箱崎1-22-1', 33.6146, 130.4234, 'https://hakozakigu.or.jp/', 'https://hakozakigu.or.jp/access/'],
  ['yasaka-jinja', '京都府', '京都市', '八坂神社', '京都府京都市東山区祇園町北側625', 35.0036, 135.7785, 'https://www.yasaka-jinja.or.jp/', 'https://www.yasaka-jinja.or.jp/event/shougatsu/'],
  ['heian-jingu', '京都府', '京都市', '平安神宮', '京都府京都市左京区岡崎西天王町97', 35.0160, 135.7824, 'https://www.heianjingu.or.jp/'],
  ['kitano-tenmangu', '京都府', '京都市', '北野天満宮', '京都府京都市上京区馬喰町', 35.0313, 135.7351, 'https://kitanotenmangu.or.jp/'],
  ['osaka-tenmangu', '大阪府', '大阪市', '大阪天満宮', '大阪府大阪市北区天神橋2-1-8', 34.6961, 135.5128, 'https://osakatemmangu.or.jp/'],
  ['shitennoji', '大阪府', '大阪市', '四天王寺', '大阪府大阪市天王寺区四天王寺1-11-18', 34.6545, 135.5165, 'https://www.shitennoji.or.jp/', 'https://www.shitennoji.or.jp/access.html'],
  ['nakayamadera', '兵庫県', '宝塚市', '中山寺', '兵庫県宝塚市中山寺2-11-1', 34.8218, 135.3677, 'https://www.nakayamadera.or.jp/'],
  ['zenkoji', '長野県', '長野市', '善光寺', '長野県長野市長野元善町491', 36.6617, 138.1878, 'https://www.zenkoji.jp/', 'https://www.zenkoji.jp/newyear-info/'],
  ['toyokawa-inari', '愛知県', '豊川市', '豊川稲荷', '愛知県豊川市豊川町1', 34.8246, 137.3921, 'https://toyokawainari.jp/'],
  ['osu-kannon', '愛知県', '名古屋市', '大須観音', '愛知県名古屋市中区大須2-21-47', 35.1598, 136.8996, 'https://www.osu-kannon.jp/'],
  ['nishiarai-daishi', '東京都', '足立区', '西新井大師', '東京都足立区西新井1-15-1', 35.7797, 139.7796, 'https://www.nishiaraidaishi.or.jp/', 'https://www.nishiaraidaishi.or.jp/event-seasons/'],
  ['takaosan-yakuoin', '東京都', '八王子市', '高尾山薬王院', '東京都八王子市高尾町2177', 35.6312, 139.2503, 'https://www.takaosan.or.jp/', 'https://www.takaosan.or.jp/sanpai/newyear_goma.html'],
  ['kanda-myojin', '東京都', '千代田区', '神田明神', '東京都千代田区外神田2-16-2', 35.7020, 139.7678, 'https://www.kandamyoujin.or.jp/', 'https://www.kandamyoujin.or.jp/event/detail/?id=2'],
  ['shibamata-taishakuten', '東京都', '葛飾区', '柴又帝釈天', '東京都葛飾区柴又7-10-3', 35.7586, 139.8780, ''],
  ['hakone-jinja', '神奈川県', '箱根町', '箱根神社', '神奈川県足柄下郡箱根町元箱根80-1', 35.2048, 139.0252, 'https://hakonejinja.or.jp/', 'https://hakonejinja.or.jp/hakone/first_visit.html'],
  ['katori-jingu', '千葉県', '香取市', '香取神宮', '千葉県香取市香取1697-1', 35.8861, 140.5287, 'https://katori-jingu.or.jp/'],
  ['kashima-jingu', '茨城県', '鹿嶋市', '鹿島神宮', '茨城県鹿嶋市宮中2306-1', 35.9687, 140.6317, 'https://kashimajingu.jp/'],
  ['kasama-inari', '茨城県', '笠間市', '笠間稲荷神社', '茨城県笠間市笠間1', 36.3860, 140.2540, 'https://www.kasama.or.jp/'],
  ['nikko-toshogu', '栃木県', '日光市', '日光東照宮', '栃木県日光市山内2301', 36.7580, 139.5988, 'https://toshogu.jp/'],
  ['sano-yakuyoke-daishi', '栃木県', '佐野市', '佐野厄除け大師', '栃木県佐野市金井上町2233', 36.3150, 139.5745, 'https://sanoyakuyokedaishi.or.jp/'],
  ['kawagoe-kitain', '埼玉県', '川越市', '川越大師 喜多院', '埼玉県川越市小仙波町1-20-1', 35.9178, 139.4893, 'https://kitain.net/'],
  ['osaki-hachimangu', '宮城県', '仙台市', '大崎八幡宮', '宮城県仙台市青葉区八幡4-6-1', 38.2724, 140.8447, 'https://www.oosaki-hachiman.or.jp/'],
  ['shiogama-jinja', '宮城県', '塩竈市', '鹽竈神社', '宮城県塩竈市一森山1-1', 38.3190, 141.0125, 'https://shiogamajinja.jp/'],
  ['kumano-nachi-taisha', '和歌山県', '那智勝浦町', '熊野那智大社', '和歌山県東牟婁郡那智勝浦町那智山1', 33.6686, 135.8904, 'https://kumanonachitaisha.or.jp/'],
  ['saijo-inari', '岡山県', '岡山市', '最上稲荷', '岡山県岡山市北区高松稲荷712', 34.7060, 133.8260, 'https://inari.ne.jp/', 'https://inari.ne.jp/access/'],
  ['kato-jinja', '熊本県', '熊本市', '加藤神社', '熊本県熊本市中央区本丸2-1', 32.8077, 130.7056, 'https://www.kato-jinja.or.jp/'],
  ['kirishima-jingu', '鹿児島県', '霧島市', '霧島神宮', '鹿児島県霧島市霧島田口2608-5', 31.8588, 130.8712, 'https://kirishimajingu.or.jp/'],
  ['naminoue-gu', '沖縄県', '那覇市', '波上宮', '沖縄県那覇市若狭1-25-11', 26.2207, 127.6713, 'https://naminouegu.jp/'],
];

export async function addNewYear2027(q: Q) {
  const [genre] = await q<{ id: number }>("SELECT id FROM genres WHERE slug = 'seasonal'");
  if (!genre) return; // まだ何も入っていない新しいデータベース
  const { enableSimpleMode } = await import('./simple');
  const now = Date.now();
  for (const [slug, pref, city, venue, address, lat, lng, official, source, start = D1, traffic = ''] of PLACES) {
    const key = venue.split(' ').pop()!, name = `${venue} 初詣`;
    const same = await q<{ id: number; name: string; published: number; auto_published: number }>(`SELECT id, name, published, auto_published FROM events
      WHERE prefecture = $1 AND (name LIKE $2 OR venue_name LIKE $2) AND start_date BETWEEN '2026-12-20' AND '2027-01-03' AND end_date >= '2027-01-01' AND is_sample = 0`, [pref, `%${key}%`]);
    const has = same.find((e) => /初詣|お正月の参拝/.test(e.name));
    // すでに公開中の「初詣」がある・人が止めた（自動公開でないのに非公開）ものは触らない
    if (has && (has.published || !has.auto_published)) continue;
    // 「歳旦祭」だけの題名のページがあれば、URL はそのままで「○○ 初詣」に育てる（同じ場所・同じ日のページを2つにしない）
    const grow = has ?? same.find((e) => /^(歳旦祭|元旦祭|元朝祭)$/.test(e.name.trim()) && e.auto_published);
    if (grow) {
      await q(`UPDATE events SET name = $2, venue_name = $3, address = $4, city = $5, start_date = $6, end_date = $7, lat = $8, lng = $9, loc_src = 'manual', loc_at = $10,
        traffic_info = CASE WHEN COALESCE(traffic_info, '') = '' THEN $11 ELSE traffic_info END, recurring = 1, special = 1, published = 1, automap_at = 0, updated_at = $10 WHERE id = $1`,
        [grow.id, name, venue, address, city, start, D3, lat, lng, now, traffic]);
      continue;
    }
    const [row] = await q<{ id: number }>(`INSERT INTO events (slug, name, genre_id, prefecture, city, venue_name, address, start_date, end_date, time_text, summary, organizer,
        official_url, source_url, source_checked_at, traffic_info, lat, lng, loc_src, loc_at, recurring, special, published, is_sample, created_at, updated_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'',$10,$11,$12,$13,'2026-12-23',$14,$15,$16,'manual',$17,1,1,1,0,$17,$17)
      ON CONFLICT (slug) DO NOTHING RETURNING id`,
      [`hatsumode-${slug}`, name, genre.id, pref, city, venue, address, start, D3, `${venue}の初詣（三が日）です。参拝できる時間・駐車場の利用は公式サイトでご確認ください。`, venue,
        official, source || official, traffic, lat, lng, now]);
    if (row) await enableSimpleMode(q, row.id); // 会場マップは定期実行で自動で作る
  }
  // 「除夜の鐘」「歳旦祭」のように寺社の名前が無い題名には、寺社の名前を付ける（Google にも人にもどこの行事か伝わるように）
  const rows = await q<{ id: number; name: string; venue_name: string | null }>("SELECT id, name, venue_name FROM events WHERE auto_published = 1 AND end_date >= '2026-12-23' AND is_sample = 0");
  for (const r of rows) {
    const n = withVenueName(r.name, r.venue_name);
    if (n !== r.name) await q('UPDATE events SET name = $2, updated_at = $3 WHERE id = $1', [r.id, n, now]);
  }
}
