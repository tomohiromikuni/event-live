import type { Q } from './db';

/**
 * GREEN×EXPO 2027（横浜の国際園芸博覧会）のページ（運営者の判断 2026-12-25「園芸博を載せる」）。
 * 192日間と長いが、来場者1,000万人以上の見込みで、駐車場・シャトルバスが全部予約制のため、「31日を超えるものは載せない」の例外にした。
 * 内容は公式サイトのアクセスのページと 2026-09-18 のお知らせだけから（2026-12-25 に確認）。
 * 会場の位置は旧上瀬谷通信施設のおおよその真ん中（manual）。北・西駐車場は公式の図が略図なので、地図には置かず一覧だけ。
 */
const SITE = 'https://expo2027yokohama.or.jp/', SRC = 'https://expo2027yokohama.or.jp/access/';
// 4駅シャトルバス：[駅, 緯度, 経度]（駅の位置は地図データ）
const STOPS: [string, number, number][] = [
  ['瀬谷駅', 35.4704, 139.48253], ['三ツ境駅', 35.46782, 139.50255], ['南町田グランベリーパーク駅', 35.5115, 139.47079], ['十日市場駅', 35.52631, 139.51659],
];
// [名前, 補足]
const LOTS: [string, string][] = [
  ['北駐車場（GREEN×EXPO 2027 会場）', '予約制・平日5,000円／土休日7,000円・国道246号・保土ヶ谷バイパス・東名から'],
  ['西駐車場（GREEN×EXPO 2027 会場）', '予約制・平日5,000円／土休日7,000円・会場の南側方面から'],
  ['イオンモール大和駐車場', 'パーク＆ライド・予約制・3,000円・繁忙期の19日間だけ・会場までシャトルバス'],
  ['イトーヨーカドー大和鶴間店駐車場', 'パーク＆ライド・予約制・3,000円・繁忙期の19日間だけ・会場までシャトルバス'],
  ['相模大野立体駐車場', 'パーク＆ライド・予約制・3,000円・繁忙期の19日間だけ・会場までシャトルバス'],
];

export async function addGreenExpo2027(q: Q) {
  const [genre] = await q<{ id: number }>("SELECT id FROM genres WHERE slug = 'seasonal'");
  if (!genre) return; // まだ何も入っていない新しいデータベース
  const now = Date.now();
  const [row] = await q<{ id: number }>(`INSERT INTO events (slug, name, genre_id, prefecture, city, venue_name, address, start_date, end_date, time_text, summary, organizer,
      official_url, source_url, source_checked_at, traffic_info, parking_info, shuttle_info, notice, notice_src, notice_at, lat, lng, loc_src, loc_at, recurring, special, published, is_sample, created_at, updated_at)
    VALUES ('green-expo-2027', 'GREEN×EXPO 2027 横浜花博', $1, '神奈川県', '横浜市瀬谷区', '旧上瀬谷通信施設', '神奈川県横浜市瀬谷区・旭区（旧上瀬谷通信施設）', '2027-03-19', '2027-09-26',
      '9:30〜21:30（最終入場 21:00）', $2, '公益社団法人2027年国際園芸博覧会協会', $3, $4, '2026-12-25', $5, $6, $7, $8, $4, $9, 35.487, 139.489, 'manual', $9, 0, 1, 1, 0, $9, $9)
    ON CONFLICT (slug) DO NOTHING RETURNING id`,
    [genre.id, '2027年国際園芸博覧会（GREEN×EXPO 2027・横浜花博）の駐車場・シャトルバス・トイレのページです。車・シャトルバス・入場のどれも事前予約が必要です。', SITE, SRC,
      '会場周辺の道路での送迎・乗り降りは控えるよう案内されています（公式）。',
      '会場の駐車場は北駐車場と西駐車場の2つで、どちらも事前予約制です。自家用車は平日5,000円・土休日7,000円、自動二輪2,000円（北駐車場だけ）。入庫は8:30〜20:00、最終出庫は22:30。障がい者等用・おもいやり駐車場は北駐車場だけです。当日のキャンセル・返金はできません。GWや9月の土休日など繁忙期の19日間は、パーク＆ライド駐車場（3,000円・予約制）も使えます。',
      '瀬谷駅・三ツ境駅・南町田グランベリーパーク駅・十日市場駅から会場へ（約10〜25分）。事前予約制。大人200円・小児100円。行きは8:30から、帰りは会場発12:00から。新横浜駅・横浜駅・みなとみらい／関内・羽田空港からの直行バスも運行予定（詳細は調整中）。',
      '駐車場・シャトルバスはどちらも事前予約が必要／入場チケットも来場日時の予約が必要／会場周辺の道路での送迎は控えるよう案内', now]);
  if (!row) return;
  const { enableSimpleMode } = await import('./simple');
  await enableSimpleMode(q, row.id); // 会場マップは定期実行で自動で作る
  const cats = new Map((await q<{ id: number; slug: string }>("SELECT id, slug FROM spot_categories WHERE slug IN ('parking', 'shuttle')")).map((c) => [c.slug, c.id]));
  const norm = (s: string) => s.normalize('NFKC').replace(/[\s・()（）「」]/g, '').toLowerCase();
  const add = (cat: 'parking' | 'shuttle', name: string, note: string, lat: number, lng: number, sort: number) =>
    q(`INSERT INTO spots (event_id, category_id, name, note, lat, lng, sort, generic, source, ext_id, src_url, src_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'official_temp',$9,$10,$11)`,
      [row.id, cats.get(cat)!, name, note, lat, lng, sort, lat ? 0 : 1, `temp:${cat}:${norm(name)}`, SRC, now]);
  for (const [i, [name, note]] of LOTS.entries()) await add('parking', name, `臨時駐車場（公式・公式サイト）・${note}・地図の位置は未確認`, 0, 0, -50 + i);
  for (const [i, [name, lat, lng]] of STOPS.entries())
    await add('shuttle', name, 'シャトルバス乗り場（公式・公式サイト）・行き先：会場／運行：8:30〜（予約制）／所要：約10〜25分／料金：大人200円・小児100円・位置は名前からの目安', lat, lng, -40 + i);
}
