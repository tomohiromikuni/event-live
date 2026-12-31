import { addDays, todayJST } from './dates';
import { homeWindowsOf } from './homeward';
import { hallPage } from './hall';
import { closedOn } from './sns/compose';

/**
 * 席からの見え方（運営者の依頼・見本で決定 2026-12-31・v25.0）：写真なし・自由文なし・選ぶだけ。終演後に来た人が選び、同じ会場の次の公演のページで開催前から見られる。
 * 席番は聞かない（だいたいの場所だけ）。ライブだけ（試合は出さない）・日本語版のみ。
 * 席の分け方を確かめられた会場だけ（2026-12-31）。先頭は床の席（左右を聞かない）。会場を足すときはここに1件。
 */
type Venue = { key: string; re: RegExp; title: string; areas: string[]; sides: string[]; /** ファンが作った3Dの見え方サイト（twconcertview.com）のページ。リンクだけ・写真や図は使わない（規約で禁止）。無ければ書かない */ sim?: string };
const BALL = ['1塁側', 'バックネット裏', '3塁側'], STAGE = ['ステージに向かって左', '正面', 'ステージに向かって右'];
const VENUES: Venue[] = [
  { key: 'kanadevia', re: /Kanadevia Hall/i, title: 'Kanadevia Hall', areas: ['アリーナ席', '第1バルコニー', '第2バルコニー', '第3バルコニー'], sides: STAGE },
  { key: 'tdome', re: /東京ドーム(?!シティ|ホテル)/, title: '東京ドーム', areas: ['アリーナ席', '1階', 'バルコニー席', '2階', '外野'], sides: BALL, sim: 'tokyo-dome' },
  { key: 'kyocera', re: /京セラドーム/, title: '京セラドーム大阪', areas: ['アリーナ席', 'スタンド下段', 'スタンド上段'], sides: BALL, sim: 'kyocera-dome-osaka' },
  { key: 'budokan', re: /日本武道館/, title: '日本武道館', areas: ['アリーナ席', '1階', '2階'], sides: STAGE, sim: 'nippon-budokan-tokyo' },
  { key: 'yokoari', re: /横浜アリーナ/, title: '横浜アリーナ', areas: ['センター席', 'アリーナ席', 'スタンド席'], sides: STAGE, sim: 'yokohama-arena' },
  { key: 'karena', re: /Kアリーナ/, title: 'Kアリーナ横浜', areas: ['アリーナ席', 'LEVEL3', 'LEVEL5', 'LEVEL7'], sides: STAGE, sim: 'k-arena-yokohama' },
  { key: 'pia', re: /ぴあアリーナ/, title: 'ぴあアリーナMM', areas: ['アリーナ席', '2階', '3階', '4階'], sides: STAGE, sim: 'pia-arena-mm-yokohama' },
  { key: 'osakajo', re: /大阪城ホール/, title: '大阪城ホール', areas: ['アリーナ席', 'スタンド席'], sides: STAGE, sim: 'osaka-jo-hall' },
  { key: 'gardent', re: /ガーデンシアター/, title: '東京ガーデンシアター', areas: ['アリーナ席', 'バルコニー1', 'バルコニー2', 'バルコニー3'], sides: STAGE, sim: 'tokyo-garden-theater' },
  { key: 'ssa', re: /GMOアリーナさいたま|さいたまスーパーアリーナ/, title: 'GMOアリーナさいたま', areas: ['アリーナ席', '200レベル', '300レベル', '400レベル', '500レベル'], sides: STAGE, sim: 'saitama-super-arena' },
  { key: 'ariake', re: /有明アリーナ/, title: '有明アリーナ', areas: ['アリーナ席', '2階', '3階', '4階'], sides: STAGE, sim: 'ariake-arena-tokyo' }, // 公式の利用案内（PDF）の客席の表：2階 A〜D・3階・4階
];
export type SeatVenue = Omit<Venue, 're'>;
type E = { name: string; venue_name?: string | null; prefecture: string; genre_slug?: string; time_text?: string | null; start_date: string; end_date: string };
export const seatKey = (venue?: string | null) => VENUES.find((v) => v.re.test(venue ?? ''))?.key;
export function seatVenue(e: E): SeatVenue | undefined {
  if (e.genre_slug === 'sports' || !hallPage(e)) return undefined;
  const v = VENUES.find((x) => x.re.test(e.venue_name ?? ''));
  return v && { key: v.key, title: v.title, areas: v.areas, sides: v.sides, sim: v.sim };
}

/** いま投稿できる公演の日：帰りの時間帯が始まったら（時刻が分からない日は次の日から）、3日後まで。無ければ null */
export function seatDay(e: E, now = Date.now()): string | null {
  for (let i = 0, d = todayJST(now); i <= 3; i++, d = addDays(d, -1)) {
    if (d < e.start_date || d > e.end_date) continue;
    if (closedOn(e.time_text, d)) continue; // 休演日
    const w = homeWindowsOf(e, d);
    if (now >= (w[0]?.[0] ?? Date.parse(`${addDays(d, 1)}T00:00:00+09:00`))) return d;
  }
  return null;
}
