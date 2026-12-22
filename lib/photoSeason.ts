import { themeFor } from './themes';

/**
 * 会場の写真がイベントの季節に合うか（運営者の了承 2026-12：仙台クリスマスマーケットに桜の写真が出ていた）。純粋な計算。
 * 手がかりは Wikimedia Commons の題名・説明・カテゴリの言葉と撮影日だけ（写真の中身は見ていない）。
 * ①季節のイベント（イルミネーション・クリスマス・雪・桜・紅葉・海）は、同じ季節だと分かる写真だけ使う（分からなければテーマ写真）
 * ②それ以外は、ちがう季節の言葉がある写真・公園などで桜の時期に撮った写真を使わない（神社や建物の写真はそのまま）
 */
type Season = 'illumination' | 'snow' | 'sakura' | 'autumn' | 'beach';
const WORDS: [Season, RegExp][] = [
  ['sakura', /cherry ?blossom|hanami|\bsakura\b(?![- ]?(city|shi|ku|ward|station))|花見|夜桜|さくらまつり|桜並木|桜の|満開|桜(?=[\s_)）(（・、。]|$)/i],
  ['autumn', /autumn|momiji|fall (colou?rs|foliage)|紅葉|もみじ|黄葉/i],
  ['snow', /\bsnow(y|ing|fall|scape)?\b|\bwinter\b|雪(?!ノ下|の下)|冬の/i],
  ['illumination', /illuminat|christmas|light[- ]?up|イルミ|ライトアップ|クリスマス/i],
  ['beach', /海水浴|海開き|swimming beach/i],
];
/** その季節の写真を出してよい月 */
const MONTHS: Record<Season, number[]> = { illumination: [11, 12, 1, 2], snow: [12, 1, 2, 3], sakura: [3, 4, 5], autumn: [10, 11, 12], beach: [6, 7, 8, 9] };
const OUTDOOR = /公園|広場|緑地|河川|堤|庭園|城|park|garden|castle/i;

export type PhotoMeta = { title: string; text?: string; date?: string };
const md = (d: string) => { const m = d.match(/(?:19|20)\d{2}[-:/.年](\d{1,2})(?:[-:/.月](\d{1,2}))?/); return m && +m[1] >= 1 && +m[1] <= 12 ? { m: +m[1], d: +(m[2] ?? 15) } : null; };

export function photoFitsSeason(ev: { name: string; start_date: string }, ph: PhotoMeta): boolean {
  const month = Number(ev.start_date.slice(5, 7));
  const all = `${ph.title} ${ph.text ?? ''}`.replace(/_/g, ' ');
  const found = WORDS.filter(([, re]) => re.test(all)).map(([s]) => s);
  const when = md(ph.date ?? '');
  const theme = themeFor({ name: ev.name })?.key as Season | undefined;
  if (theme && theme in MONTHS) return found.includes(theme) || (!found.length && !!when && MONTHS[theme].includes(when.m) && theme !== 'illumination');
  if (found.length) return found.some((s) => MONTHS[s].includes(month));
  const blossom = !!when && ((when.m === 3 && when.d >= 20) || when.m === 4 || (when.m === 5 && when.d <= 10));
  return !(blossom && OUTDOOR.test(all) && !MONTHS.sakura.includes(month));
}
