import type { Q } from './db';
import { composePost } from './share';
import { todayJST } from './dates';

/**
 * 大型のカウントダウン3つのページ（運営者の依頼 2026-12-26「カウントダウン系の大型イベントも出して」「作ったら X で出す」）。毎年開催・URL は同じまま。
 * 書いてあるのは確かめたことだけ（2026-12-26 に確認）：
 * ・COUNTDOWN JAPAN：会場の幕張メッセの公式サイト（催しのページ・アクセス）。大会の公式サイトは自動の読み取りを断っているので読まない
 * ・ハウステンボス：公式サイトの12/31の交通アクセス・よくあるご質問
 * ・芝山カウントダウン花火：実行委員会のプレスリリース（記事・検索で内容を確認）
 * 芝山の会場の位置は、住所から定期実行の「会場の位置の点検」で決める（loc_src は空のまま）。来年は日付・料金を直して使う。
 */
type Lot = { cat: 'parking' | 'shuttle'; name: string; note: string; lat?: number; lng?: number };
type Page = {
  slug: string; like: string; name: string; genre: string; pref: string; city: string; venue: string; address: string; start: string; end: string; time: string; summary: string; org: string;
  site: string; src: string; from: string; parking: string; shuttle: string; traffic: string; toilet: string; notice: string; crowd: string; fee: string; lat: number; lng: number; lots: Lot[]; tweet: string[]; tags: string[];
};
const HTB = 'https://www.huistenbosch.co.jp/event/countdown/2026-2027/';
const PAGES: Page[] = [
  {
    slug: 'countdown-japan-makuhari', like: 'COUNTDOWN JAPAN', name: 'COUNTDOWN JAPAN 26/27（幕張メッセ）', genre: 'music', pref: '千葉県', city: '千葉市美浜区', venue: '幕張メッセ', address: '千葉県千葉市美浜区中瀬2-1',
    start: '2026-12-26', end: '2027-01-01', time: '12/26・27・29・30：開場9:30／開演12:00／終演20:40。12/31：開場12:30／開演15:40／終演は翌朝5:00（予定）。12/28は休演日',
    summary: '年越しロックフェス COUNTDOWN JAPAN 26/27 の、会場周辺の駐車場・トイレ・混雑状況のページです。', org: 'ロッキング・オン・ジャパン／株式会社幕張メッセ',
    site: 'https://countdownjapan.jp/', src: 'https://www.m-messe.co.jp/access/', from: '幕張メッセ',
    parking: '幕張メッセ駐車場（美浜区豊砂3-1）：普通車1日1回1,000円・5,000台・予約不可。ふだんの営業は8:00〜23:00（入庫は21:00まで）。12/31の深夜の営業は公式でご確認ください。県営第一地下駐車場は2027/1/31まで閉鎖中です。',
    shuttle: '', traffic: '', toilet: '', notice: '県営第一地下駐車場は1/31まで閉鎖中／12/28は休演日／12/31の終演は翌朝5時の予定', crowd: '', fee: '',
    lat: 35.64717, lng: 140.03413,
    lots: [{ cat: 'parking', name: '幕張メッセ駐車場', note: '1日1回1,000円・5,000台・予約不可・ふだんは8:00〜23:00' }, { cat: 'parking', name: '幕張新都心県営第二地下駐車場', note: '20分100円・24時間最大1,000円・459台・24時間営業' }],
    tweet: ['【COUNTDOWN JAPAN 26/27】', '幕張メッセ駐車場は5,000台・1日1,000円（予約不可）。県営第一地下駐車場は閉鎖中です。', '満車・混雑の様子は来場者の投稿でわかります。'], tags: ['#イベナウ', '#CDJ2627', '#幕張メッセ'],
  },
  {
    slug: 'huistenbosch-countdown', like: 'ハウステンボス', name: 'ハウステンボス カウントダウン', genre: 'fireworks', pref: '長崎県', city: '佐世保市', venue: 'ハウステンボス', address: '長崎県佐世保市ハウステンボス町1-1',
    start: '2026-12-31', end: '2027-01-01', time: '12/31 10:00〜26:00（最終入場24:00）。花火は24:00から約10分間（予定）',
    summary: '年越しの瞬間に5,000発の花火が上がる、ハウステンボスのカウントダウンの駐車場・トイレ・渋滞のページです。', org: 'ハウステンボス株式会社',
    site: `${HTB}newyearseve/`, src: `${HTB}access/car/`, from: '公式サイト',
    parking: '12/31の料金：第1〜第3駐車場は3,000円（8:00オープン）、第4駐車場は2,500円（オープン時間未定・現金のみ）、第5駐車場は2,500円（16:00オープン予定・現金のみ）。予約はできません。公式は、渋滞を避けるため早岐駅・佐世保駅周辺の駐車場に停めてJRで来る方法もすすめています。',
    shuttle: '', traffic: '当日はお昼ごろから終日、周辺道路が渋滞する可能性があります（公式）。JRは増便・増結があります。',
    toilet: '花火の特別観覧会場の内外に、ふだんからあるトイレがあります（公式）。', notice: '駐車場は早い時間に満車になる見込み／駐車場の予約はできません／レンブラント駐車場は12/31は使えません',
    crowd: 'お昼ごろから終日渋滞の可能性。花火のあとは周辺道路が大変混雑', fee: '入場チケットが必要（当日は窓口が混むため、公式は事前購入をすすめています）',
    lat: 33.0861, lng: 129.7885,
    lots: [1, 2, 3, 4, 5].map((n) => ({ cat: 'parking' as const, name: `ハウステンボス 第${n}駐車場`, note: n < 4 ? '12/31は3,000円・8:00オープン' : n === 4 ? '12/31は2,500円（現金のみ）・オープン時間未定' : '12/31は2,500円（現金のみ）・16:00オープン予定' })),
    tweet: ['【ハウステンボス カウントダウン】', '12/31の駐車場は5か所、2,500〜3,000円・予約不可。', '公式は早い時間の満車と、昼ごろからの渋滞を予想しています。'], tags: ['#イベナウ', '#ハウステンボス', '#カウントダウン'],
  },
  {
    slug: 'shibayama-countdown-hanabi', like: '芝山カウントダウン', name: '芝山カウントダウン花火2027', genre: 'fireworks', pref: '千葉県', city: '芝山町', venue: '芝山仁王尊', address: '千葉県山武郡芝山町芝山298',
    start: '2026-12-31', end: '2027-01-01', time: '1/1 0:00から約20分間（打ち上げ1,029発の予定）', summary: '元日の午前0時に始まる花火の、無料駐車場・送迎バス・交通規制のページです。', org: '芝山カウントダウン花火実行委員会',
    site: 'https://prtimes.jp/main/html/rd/p/000000002.000195568.html', src: 'https://prtimes.jp/main/html/rd/p/000000002.000195568.html', from: '主催者の発表',
    parking: '無料駐車場が、芝山町役場と芝山文化センターの2か所にあります。花火会場へは無料の送迎バスで。',
    shuttle: '芝山町役場の敷地内から花火会場へ無料。始発22:00、花火会場からの最終便は1:30（予定）。', traffic: '12/31の22:00以降、会場周辺で大幅な交通規制が予定されています。係員の案内に従ってください。', toilet: '',
    notice: '12/31の22時以降は会場周辺で大幅な交通規制／荒天のときは中止', crowd: '', fee: '無料', lat: 0, lng: 0,
    lots: [{ cat: 'parking', name: '芝山町役場', note: '無料・送迎バス乗り場あり', lat: 35.693054, lng: 140.414295 }, { cat: 'parking', name: '芝山文化センター', note: '無料' },
      { cat: 'shuttle', name: '芝山町役場（敷地内）', note: '行き先：花火会場／運行：22:00〜・会場からの最終は1:30（予定）／料金：無料', lat: 35.693121, lng: 140.414166 }],
    tweet: ['【芝山カウントダウン花火2027】', '元日0時から約20分・1,029発の予定。', '無料駐車場は町役場と文化センターの2か所。22時以降は会場周辺で交通規制です。'], tags: ['#イベナウ', '#芝山カウントダウン花火', '#芝山町'],
  },
];

export async function addCountdown2027(q: Q) {
  const now = Date.now(), base = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.evenow.jp';
  const genres = new Map((await q<{ id: number; slug: string }>('SELECT id, slug FROM genres')).map((g) => [g.slug, g.id]));
  if (!genres.size) return; // まだ何も入っていない新しいデータベース
  const { enableSimpleMode } = await import('./simple');
  const cats = new Map((await q<{ id: number; slug: string }>("SELECT id, slug FROM spot_categories WHERE slug IN ('parking', 'shuttle')")).map((c) => [c.slug, c.id]));
  const norm = (s: string) => s.normalize('NFKC').replace(/[\s・()（）「」]/g, '').toLowerCase();
  for (const p of PAGES) {
    // 自動収集ですでに公開していれば作らない（同じ催しのページを2つにしない）
    const [same] = await q(`SELECT id FROM events WHERE prefecture = $1 AND name LIKE $2 AND start_date >= '2026-12-20' AND start_date <= '2027-01-01' AND is_sample = 0 AND published = 1`, [p.pref, `%${p.like}%`]);
    if (same) continue;
    const [row] = await q<{ id: number }>(`INSERT INTO events (slug, name, genre_id, prefecture, city, venue_name, address, start_date, end_date, time_text, summary, organizer, official_url, source_url, source_checked_at,
        parking_info, shuttle_info, traffic_info, toilet_info, notice, notice_src, notice_at, crowd_info, ticket_info, lat, lng, loc_src, loc_at, recurring, special, published, is_sample, created_at, updated_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'2026-12-26',$15,$16,$17,$18,$19,$14,$25,$20,$21,$22,$23,$24,$25,1,1,1,0,$25,$25)
      ON CONFLICT (slug) DO NOTHING RETURNING id`,
      [p.slug, p.name, genres.get(p.genre) ?? genres.get('seasonal')!, p.pref, p.city, p.venue, p.address, p.start, p.end, p.time, p.summary, p.org, p.site, p.src,
        p.parking, p.shuttle, p.traffic, p.toilet, p.notice, p.crowd, p.fee, p.lat, p.lng, p.lat ? 'manual' : '', now]);
    if (!row) continue;
    await enableSimpleMode(q, row.id); // 会場マップは定期実行で自動で作る
    for (const [i, l] of p.lots.entries()) {
      // 会場のふだんの駐車場は「常設」（オレンジの臨時にしない）。芝山の2か所は当日だけの無料駐車場
      const label = l.cat === 'shuttle' ? `シャトルバス乗り場（公式・${p.from}）` : p.slug.startsWith('shibayama') ? `臨時駐車場（公式・${p.from}）` : `駐車場（常設・公式・${p.from}）`;
      await q(`INSERT INTO spots (event_id, category_id, name, note, lat, lng, sort, generic, source, ext_id, src_url, src_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'official_temp',$9,$10,$11)`,
        [row.id, cats.get(l.cat)!, l.name, `${label}・${l.note}・${l.lat ? '位置は名前からの目安' : '地図の位置は未確認'}`, l.lat ?? 0, l.lng ?? 0, -50 + i, l.lat ? 0 : 1, `temp:${l.cat}:${norm(l.name)}`, p.src, now]);
    }
    // X の下書き（運営者の依頼「作ったら X で出す」）。今日始まるものは当日案内と同じ鍵＝朝の自動の下書きと重ならない
    const today = todayJST(), on = p.start <= today;
    await q(`INSERT INTO sns_posts (event_id, channel, kind, text, dedupe_key, status, snapshot, created_at, updated_at) VALUES ($1, 'x', $2, $3, $4, 'draft', '', $5, $5) ON CONFLICT (dedupe_key) DO NOTHING`,
      [row.id, on ? 'today' : 'new', composePost(p.tweet, `${base}/events/${p.slug}?ref=x_auto`, p.tags, 240), on ? `today:${row.id}:${today}` : `new:${row.id}`, now]);
  }
  // 市・県が違っていた2件（2026-12-26 に発見）。グリーンランドは熊本県荒尾市（位置は合っている）
  await q(`UPDATE events SET prefecture = '熊本県', city = '荒尾市', updated_at = $1 WHERE slug = 'ev-mx6zz2euso8' AND city = '大牟田市'`, [now]);
  // 上越国際スキー場は上越市ではなく南魚沼市（約50km離れた所を指していた）：位置を消し、住所から探し直す
  const [j] = await q<{ id: number }>(`UPDATE events SET city = '南魚沼市', address = '新潟県南魚沼市樺野沢112-1', lat = 0, lng = 0, loc_src = '', loc_at = 0, automap_at = 0, updated_at = $1 WHERE slug = 'ev-mxlk9hq744s' AND city = '上越市' RETURNING id`, [now]);
  if (j) {
    await q(`DELETE FROM spots s WHERE s.event_id = $1 AND s.source = 'osm' AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.spot_id = s.id)`, [j.id]);
    await q(`DELETE FROM map_shapes WHERE event_id = $1 AND style = 'venue'`, [j.id]);
  }
}
