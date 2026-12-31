import { hallPage } from './hall';

/**
 * 席からの見え方：ファンが作った3Dの見え方サイト（twconcertview.com・非公式）へのリンクだけ（運営者の判断 2026-12-31・v25.5：
 * 開催前から見られるため、来た人の投稿と席の図（v25.0〜25.4）はやめた）。写真や図は使わない・埋め込まない（規約で禁止）。ライブだけ・会場を足すときはここに1件。
 */
const VENUES: [RegExp, string, string][] = [
  [/東京ドーム(?!シティ|ホテル)/, '東京ドーム', 'tokyo-dome'], [/京セラドーム/, '京セラドーム大阪', 'kyocera-dome-osaka'], [/日本武道館/, '日本武道館', 'nippon-budokan-tokyo'],
  [/横浜アリーナ/, '横浜アリーナ', 'yokohama-arena'], [/Kアリーナ/, 'Kアリーナ横浜', 'k-arena-yokohama'], [/ぴあアリーナ/, 'ぴあアリーナMM', 'pia-arena-mm-yokohama'],
  [/大阪城ホール/, '大阪城ホール', 'osaka-jo-hall'], [/ガーデンシアター/, '東京ガーデンシアター', 'tokyo-garden-theater'],
  [/GMOアリーナさいたま|さいたまスーパーアリーナ/, 'GMOアリーナさいたま', 'saitama-super-arena'], [/有明アリーナ/, '有明アリーナ', 'ariake-arena-tokyo'],
];
export function seatLink(e: { name: string; venue_name?: string | null; prefecture: string; genre_slug?: string }): { title: string; url: string } | undefined {
  if (e.genre_slug === 'sports' || !hallPage(e)) return undefined;
  const v = VENUES.find(([re]) => re.test(e.venue_name ?? ''));
  return v && { title: v[1], url: `https://twconcertview.com/ja/3d/${v[2]}` };
}
