import type { Q } from './db';

/**
 * 2027年1月のライブのグッズ売り場の場所と販売時間（運営者の依頼「はい　おすすめで」2027-01-01）。
 * どれも公式サイトの販売の案内で確かめたもの。場所は、公式に「どこか」が分かる書き方のものだけ（「会場」「物販ブース」だけのものは空のまま）。
 * 当てはめは名前・会場・初日で見る（ページのURLは自動で付くため）。手で入れたもの（goods_manual）・もう入っているものは変えない。
 */
const TOUKEN = 'https://musical-toukenranbu.jp/contents/help_musical/shinkenranbusai2026_buppan2', INABA = 'https://bz-vermillion.com/en5/goods.html',
  TOBE = 'https://tobe-store.jp/blogs/information/108', BF = 'https://befirst.tokyo/tour/dometour2027/news/113/', OUT_IN = '会場の外（全商品）／会場の中（一部の商品・開演まで）';

/** 名前の言葉・会場の言葉・初日・売り場（無ければ空）・時間・公式の案内 */
const T: [string, string, string, string, string, string][] = [
  ['香取慎吾', '日本武道館', '2027-01-03', '中道場棟', '1/3 11:00〜17:00、1/4 9:00〜13:00、終演後も', 'https://contents.atarashiichizu.com/?page_id=28913'],
  ['TOMORROW X TOGETHER', '東京ドーム', '2027-01-07', '22G常設テント（カプセルトイ）／事前注文の受け取り', '1/7 10:30〜、1/8 11:30〜（カプセルトイ）', 'https://txt-official.jp/news/4e690faf065f'],
  ['真剣乱舞祭', 'サンドーム福井', '2027-01-09', OUT_IN, '1/9 12:00〜、1/10・11 9:00〜、終演後も', TOUKEN],
  ['真剣乱舞祭', 'Sky Expo', '2027-01-15', OUT_IN, '1/15 12:00〜、1/16・17 9:00〜、終演後も', TOUKEN],
  ['真剣乱舞祭', 'マリンメッセ', '2027-01-22', OUT_IN, '1/22 12:00〜、1/23・24 9:00〜、終演後も', TOUKEN],
  ['真剣乱舞祭', '有明アリーナ', '2027-01-28', OUT_IN, '1/28・29 12:00〜、1/30・31 10:00〜、終演後も', TOUKEN],
  ['宮本浩次', 'クロコくんホール|ガイシ', '2027-01-05', '', '開場の3時間半前〜終演後', 'https://miyamotohiroji.com/news/'],
  ['Morfonica', 'Kanadevia', '2027-01-09', '', '12:00〜16:30（先行）、開場後は17:00〜18:00', 'https://bang-dream.com/events/eleganza/'],
  ['羽生結弦', 'ぴあアリーナ', '2027-01-09', '', '各日 10:30〜（はじめは整理券のみ）、終演後も', 'https://whitebox.icestory.jp/goods.html'],
  ['Number_i', 'バンテリンドーム', '2027-01-09', '', '1/9 12:00〜17:00、1/10 9:00〜19:00、1/11 13:00〜17:00', TOBE],
  ['Number_i', 'PayPayドーム', '2027-01-16', '', '1/16 12:00〜17:00、1/17 13:00〜17:00', TOBE],
  ['BE:FIRST', '東京ドーム', '2027-01-11', '', '両日 11:00〜', BF],
  ['BE:FIRST', '京セラドーム', '2027-01-16', '', '両日 10:00〜', BF],
  ['稲葉浩志', 'GLION', '2027-01-09', '', '両日 11:00〜（整理券が必要）', INABA],
  ['稲葉浩志', 'ポートメッセ', '2027-01-16', '', '両日 11:00〜（整理券が必要）', INABA],
  ['稲葉浩志', 'セキスイハイム', '2027-01-23', '', '11:00〜（整理券が必要）', INABA],
  ['稲葉浩志', 'Kアリーナ', '2027-01-28', '', '1/28 12:00〜、1/30・31 11:00〜（整理券が必要）', INABA],
];

export async function goodsPlaces2027(q: Q) {
  for (const [name, venue, day, shops, note, src] of T) await q(`UPDATE events SET goods_shops = CASE WHEN $4 <> '' THEN $4 ELSE goods_shops END, goods_note = $5, goods_src = $6, updated_at = $7
    WHERE name ILIKE '%' || $1 || '%' AND venue_name ~ $2 AND start_date = $3 AND goods_manual = 0`, [name.replace(/_/g, '\\_'), venue, day, shops, note, src, Date.now()]);
}
