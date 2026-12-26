import type { Q } from './db';

/**
 * 国立競技場（MUFGスタジアム）の1月の試合5日分のページ（運営者の依頼 2026-12-26「数万規模のスポーツイベントも拾いたい」）。毎年開催・URL は同じまま。
 * 書いてあるのは確かめたことだけ（2026-12-26 に確認）：
 * ・日程・時刻・主催：会場の公式サイトのスケジュールと、日本サッカー協会・日本ラグビーフットボール協会の発表（どちらも一致）
 * ・駐車場・トイレ・混雑・駅：会場の公式サイトのよくあるご質問・アクセス・ご来場ガイド
 * 館内図は作っていない（会場の中のトイレの場所をまだ確かめていない）。位置は地図データの国立競技場。来年は日付・時刻・回数を直して使う。
 */
const SITE = 'https://jns-e.com';
type Game = { slug: string; like: string; name: string; day: string; time: string; summary: string; org: string; src: string };
const JFA = '日本サッカー協会', RUGBY = '日本ラグビーフットボール協会';
const GAMES: Game[] = [
  { slug: 'emperors-cup-final', like: '天皇杯', name: '天皇杯・皇后杯 決勝（国立競技場）', day: '2027-01-01', time: '8:30開場（予定）。皇后杯 決勝 10:05／天皇杯 決勝 13:45 キックオフ（予定）',
    summary: '元日に国立競技場で同じ日に行われる、第106回天皇杯と第48回皇后杯の決勝の、周辺のトイレ・駐車場・混雑状況のページです。', org: JFA, src: 'https://www.jfa.jp/news/00037037/' },
  { slug: 'university-rugby-semifinal', like: '大学ラグビー', name: '全国大学ラグビー選手権 準決勝（国立競技場）', day: '2027-01-02', time: '第1試合 12:22／第2試合 14:42 キックオフ',
    summary: '第63回全国大学ラグビーフットボール選手権大会 準決勝2試合の、国立競技場周辺のトイレ・駐車場・混雑状況のページです。', org: RUGBY, src: 'https://www.rugby-japan.jp/news/54283' },
  { slug: 'highschool-soccer-semifinal', like: 'サッカー選手権', name: '全国高校サッカー選手権 準決勝（国立競技場）', day: '2027-01-09', time: '10:00開門。第1試合 12:05／第2試合 14:20 キックオフ',
    summary: '第105回全国高校サッカー選手権大会 準決勝2試合の、国立競技場周辺のトイレ・駐車場・混雑状況のページです。', org: `${JFA}／民間放送43社`, src: 'https://www.jfa.jp/match/alljapan_highschool_2026/schedule_result/' },
  { slug: 'university-rugby-final', like: '大学ラグビー', name: '全国大学ラグビー選手権 決勝（国立競技場）', day: '2027-01-10', time: '13:16 キックオフ',
    summary: '第63回全国大学ラグビーフットボール選手権大会 決勝の、国立競技場周辺のトイレ・駐車場・混雑状況のページです。', org: RUGBY, src: 'https://www.rugby-japan.jp/news/54283' },
  { slug: 'highschool-soccer-final', like: 'サッカー選手権', name: '全国高校サッカー選手権 決勝（国立競技場）', day: '2027-01-11', time: '12:00開門・14:05 キックオフ',
    summary: '第105回全国高校サッカー選手権大会 決勝の、国立競技場周辺のトイレ・駐車場・混雑状況のページです。', org: `${JFA}／民間放送43社`, src: 'https://www.jfa.jp/match/alljapan_highschool_2026/schedule_result/' },
];
const PARKING = '国立競技場に、一般のお客様が使える駐車場・駐輪場はありません（公式）。公式は公共交通機関か、近隣の駐車場などの利用を案内しています。駅からの徒歩：国立競技場駅（A2出口）1分、千駄ケ谷駅・信濃町駅 各5分、外苑前駅（2b出口）9分。';
const TOILET = 'スタジアムのまわり（北西・東・南東）に、だれでも使えるトイレが1か所ずつあります。男性用・女性用・車いす使用者用、7時〜21時（公式）。';
const CROWD = '当日は最寄り駅・入場ゲート・場内のトイレと売店が大変混雑するため、時間に余裕をもった来場を案内';

export async function addKokuritsu2027(q: Q) {
  const now = Date.now();
  const genre = (await q<{ id: number }>("SELECT id FROM genres WHERE slug = 'sports'"))[0];
  if (!genre) return; // まだ何も入っていない新しいデータベース
  const { enableSimpleMode } = await import('./simple');
  for (const g of GAMES) {
    // 自動収集ですでに公開していれば作らない（同じ試合のページを2つにしない）
    const [same] = await q(`SELECT id FROM events WHERE prefecture = '東京都' AND name LIKE $1 AND start_date = $2 AND end_date = $2 AND is_sample = 0 AND published = 1`, [`%${g.like}%`, g.day]);
    if (same) continue;
    const [row] = await q<{ id: number }>(`INSERT INTO events (slug, name, genre_id, prefecture, city, venue_name, address, start_date, end_date, time_text, summary, organizer, official_url, source_url, source_checked_at,
        parking_info, shuttle_info, traffic_info, toilet_info, notice, notice_src, notice_at, crowd_info, ticket_info, lat, lng, loc_src, loc_at, recurring, special, published, is_sample, created_at, updated_at)
      VALUES ($1,$2,$3,'東京都','新宿区','国立競技場（MUFGスタジアム）','東京都新宿区霞ヶ丘町10-1',$4,$4,$5,$6,$7,$8,$9,'2026-12-26',$10,'','',$11,'一般の人が使える駐車場・駐輪場はありません',$12,$13,$14,'',$15,$16,'manual',$13,1,1,1,0,$13,$13)
      ON CONFLICT (slug) DO NOTHING RETURNING id`,
      [g.slug, g.name, genre.id, g.day, g.time, g.summary, g.org, g.src, `${SITE}/access/`, PARKING, TOILET, `${SITE}/faq/`, now, CROWD, 35.67777, 139.71471]);
    if (row) await enableSimpleMode(q, row.id); // 地図とまわりのトイレ・駐車場は定期実行が入れる（quickMapSpecial・0円）
  }
}
