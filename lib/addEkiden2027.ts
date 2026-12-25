import type { Q } from './db';

/**
 * 正月の駅伝2つのページ（運営者の依頼 2026-12「駅伝2つを公開する」）。毎年開催・URL は同じまま。
 * 書いてあるのは公式の資料で確かめたことだけ（2026-12-25 に確認）：
 * ・箱根駅伝：大会公式サイトの「交通規制のご案内（神奈川）」「観光客の皆様へ」と関東学生陸上競技連盟の「箱根山間部規制図」。会場は人が集まる芦ノ湖だけ
 * ・ニューイヤー駅伝：群馬県のページ（応援ポイント＝無料駐車場13か所・計2,475台）とコースマップ
 * 会場の位置は地図データ（OpenStreetMap）の箱根町港・群馬県庁で決めた（manual）。来年は日付・規制・駐車場の一覧を直して使う。
 */
const HAKONE = {
  site: 'https://www.hakone-ekiden.jp/', src: 'https://www.hakone-ekiden.jp/regulation/',
  traffic: `芦ノ湖周辺（公式の規制図・時刻は目安）。【1/2 往路】12:00ごろから、箱根関所南・一の鳥居・元箱根・八丁の各交差点で箱根神社方面が通行止め。先頭の通過予定は元箱根13:14・箱根関所南13:20。【1/3 復路】7:30ごろから箱根関所南で箱根神社方面が通行止め（スタート8:00）。国道1号は小涌園・宮ノ下・大平台・三枚橋でも選手の通過に合わせて通行止めになります。う回は箱根新道・箱根ターンパイク（有料）。コース上は駐車禁止です。`,
  parking: 'コース周辺は大変混雑するため、公式は当日の車の利用を控えるよう呼びかけています。コース上は駐車禁止です。',
  notice: '当日はコース周辺の道路で車の利用を控えるよう案内／1/2は12時ごろから芦ノ湖周辺の国道1号が通行止め／1/3は7時半ごろから芦ノ湖周辺が通行止め',
};
const NYE_SRC = 'https://www.pref.gunma.jp/page/778045.html';
// 応援ポイント（無料駐車場）：[名前, 市, 所在地, 台数, 区間]
const POINTS: [string, string, string, number, string][] = [
  ['群馬県教科書販売株式会社', '高崎市', '小八木町1740-5', 45, '1区'], ['JAたかさき本店', '高崎市', '新保町1482', 170, '2区'],
  ['たむらや南部店', '前橋市', '公田町4665', 44, '2区'], ['セキチュー前橋駒形店', '前橋市', '東善町43-1', 280, '2区'],
  ['JA佐波伊勢崎本店', '伊勢崎市', '連取町3096-1', 150, '2区'], ['境総合文化センター西駐車場', '伊勢崎市', '境木島818', 363, '3区'],
  ['道の駅おおた', '太田市', '粕川町701-1', 150, '3区'], ['沢野行政センター・沢野スポーツ広場', '太田市', '高林西町882-5ほか', 100, '4区'],
  ['東毛産業技術センター', '太田市', '吉沢町1058-5', 100, '5区'], ['桐生競艇場 みどり市営第1駐車場', 'みどり市', '阿左美1165-2ほか', 550, '6区'],
  ['みどり市笠懸庁舎', 'みどり市', '鹿2952ほか', 150, '6区'], ['フレッセイ赤堀店', '伊勢崎市', '曲沢町196-1', 253, '7区'],
  ['群馬県勤労福祉センター', '前橋市', '野中町361-2', 120, '7区'],
];
const NYE = {
  traffic: 'コース上は、先頭の通過予定時刻のおおむね15分前から約45分間の交通規制（公式）。6区・7区の一部は12:30〜14:00に全面通行止めです。先頭の通過予定：高崎市役所9:49、伊勢崎市役所10:50、太田市役所11:51、桐生市役所12:35。スタート・フィニッシュは群馬県庁です。',
  parking: '沿道の応援用に、無料駐車場「応援ポイント」が13か所・計2,475台（公式）。先頭の通過予定の1時間前から、最後の走者の通過の約30分後まで使えます。満車のときはほかの応援ポイントへ。群馬県庁の県民駐車場は2時間まで無料です。',
  notice: '応援ポイント（無料駐車場）に仮設トイレはありません／6区・7区の一部は12:30〜14:00が全面通行止め／松原橋公園の応援ポイントは今年はありません',
};

export async function addEkiden2027(q: Q) {
  const [genre] = await q<{ id: number }>("SELECT id FROM genres WHERE slug = 'sports'");
  if (!genre) return; // まだ何も入っていない新しいデータベース
  const { enableSimpleMode } = await import('./simple');
  const now = Date.now();
  const add = async (e: { slug: string; name: string; pref: string; city: string; venue: string; address: string; start: string; end: string; time: string; summary: string; org: string;
    site: string; src: string; traffic: string; parking: string; toilet: string; notice: string; lat: number; lng: number }) => {
    // 自動収集ですでに入っていれば作らない（同じ日・同じ名前のページを2つにしない）
    const [same] = await q(`SELECT id FROM events WHERE prefecture = $1 AND name LIKE $2 AND start_date BETWEEN '2027-01-01' AND '2027-01-03' AND is_sample = 0 AND published = 1`, [e.pref, `%${e.name.split(/[（ ]/)[0]}%`]);
    if (same) return null;
    const [row] = await q<{ id: number }>(`INSERT INTO events (slug, name, genre_id, prefecture, city, venue_name, address, start_date, end_date, time_text, summary, organizer,
        official_url, source_url, source_checked_at, traffic_info, parking_info, toilet_info, notice, notice_src, notice_at, lat, lng, loc_src, loc_at, recurring, special, published, is_sample, created_at, updated_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'2026-12-25',$15,$16,$17,$18,$14,$21,$19,$20,'manual',$21,1,1,1,0,$21,$21)
      ON CONFLICT (slug) DO NOTHING RETURNING id`,
      [e.slug, e.name, genre.id, e.pref, e.city, e.venue, e.address, e.start, e.end, e.time, e.summary, e.org, e.site, e.src, e.traffic, e.parking, e.toilet, e.notice, e.lat, e.lng, now]);
    if (row) await enableSimpleMode(q, row.id); // 会場マップは定期実行で自動で作る
    return row?.id ?? null;
  };

  await add({
    slug: 'hakone-ekiden-ashinoko', name: '箱根駅伝（芦ノ湖）', pref: '神奈川県', city: '箱根町', venue: '芦ノ湖', address: '神奈川県足柄下郡箱根町箱根',
    start: '2027-01-02', end: '2027-01-03', time: '1/2 往路：東京・大手町を8:00スタート、芦ノ湖の箱根関所南は13:20ごろ通過予定／1/3 復路：芦ノ湖を8:00スタート',
    summary: '第103回箱根駅伝の、往路のゴール・復路のスタート（芦ノ湖）周辺の駐車場・トイレ・交通規制のページです。', org: '関東学生陸上競技連盟',
    site: HAKONE.site, src: HAKONE.src, traffic: HAKONE.traffic, parking: HAKONE.parking, toilet: '', notice: HAKONE.notice, lat: 35.1897, lng: 139.0254,
  });
  // 同じ日に箱根神社へ行く人にも、駅伝の規制を伝える（まだ交通規制の案内が無いときだけ）
  await q(`UPDATE events SET traffic_info = $1, updated_at = $2 WHERE slug = 'hatsumode-hakone-jinja' AND COALESCE(traffic_info, '') = ''`,
    ['（箱根駅伝の公式の規制図）1/2は12:00ごろから、1/3は7:30ごろから、箱根駅伝のため元箱根・箱根関所南などの交差点で箱根神社方面が通行止めになります。', now]);

  // 応援ポイントは5つの市に散らばっているので、市は空にする（「前橋市の臨時駐車場」と出さない・Google マップの検索も県名だけに）
  const id = await add({
    slug: 'new-year-ekiden-gunma', name: 'ニューイヤー駅伝', pref: '群馬県', city: '', venue: '群馬県庁', address: '群馬県前橋市大手町1-1-1',
    start: '2027-01-01', end: '2027-01-01', time: '9:15 スタート（群馬県庁）。県庁のパブリックビューイングは9:30〜14:30',
    summary: '第71回全日本実業団対抗駅伝競走大会（ニューイヤー駅伝）の、応援用の無料駐車場・トイレ・交通規制のページです。スタート・フィニッシュは群馬県庁です。', org: '',
    site: NYE_SRC, src: NYE_SRC, traffic: NYE.traffic, parking: NYE.parking, toilet: '応援ポイント（無料駐車場）に仮設トイレは設置されません（公式）。', notice: NYE.notice, lat: 36.3911, lng: 139.0609,
  });
  if (!id) return;
  const [cat] = await q<{ id: number }>("SELECT id FROM spot_categories WHERE slug = 'parking'");
  for (const [i, [name, city, addr, cars, leg]] of POINTS.entries()) {
    const key = name.normalize('NFKC').replace(/[\s・()（）「」]/g, '').toLowerCase();
    await q(`INSERT INTO spots (event_id, category_id, name, note, lat, lng, sort, generic, source, ext_id, src_url, src_at) VALUES ($1,$2,$3,$4,0,0,$5,1,'official_temp',$6,$7,$8)`,
      [id, cat.id, `${name}（${city}）`, `臨時駐車場（公式・公式サイト）・無料の応援ポイント・${leg}・${cars}台・${city}${addr}・地図の位置は未確認`, -50 + i, `temp:parking:${key}`, NYE_SRC, now]);
  }
}
