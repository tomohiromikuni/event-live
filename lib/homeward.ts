import { addDays, isEnded, isOngoing, todayJST } from './dates';
import { noShow, showTimes } from './gateFirst';
import { floorOf, hallPage } from './hall';
import { EXITS } from './venueExits';
import { EXPO_RE, isIndoorShow } from './goods';
import type { Show } from './showEnd';
import { BUS_SHOP, exShop, OUT_SHOP, stShop } from './homeShop';

/**
 * 帰りの混雑（運営者の判断 2026-12-31・v24.7）：ライブ・試合・展示場の催し（コミケ・オートサロンなど・v24.8）の終わるころだけ、ページのいちばん上に「会場の出口」と「帰りの駅」を出す。
 * 投稿はグッズ・入場の列と同じ表（goods_reports の shop を「q:out」「q:st:駅名」）。地図には出さない・人数は聞かない。
 * 駅は会場の公式の「アクセス」に書かれた、近いものから2つまで（2026-12-31 に確認）。分からない会場は入れない＝出口だけになる（推測しない）。
 */
const STATIONS: [RegExp, string[]][] = [
  [/東京ドーム|Kanadevia Hall/, ['水道橋駅', '後楽園駅']], [/日本武道館/, ['九段下駅']], [/ぴあアリーナ/, ['みなとみらい駅', '桜木町駅']], [/Kアリーナ/, ['新高島駅', '横浜駅']],
  [/横浜アリーナ/, ['新横浜駅']], [/日産スタジアム/, ['新横浜駅', '小机駅']], [/横浜スタジアム/, ['関内駅', '日本大通り駅']], [/国立競技場|MUFGスタジアム/, ['国立競技場駅', '千駄ケ谷駅']],
  [/有明アリーナ/, ['新豊洲駅', '有明テニスの森駅']] /* 公式の「帰路ルート」 */, [/ガーデンシアター/, ['有明駅', '国際展示場駅']], [/ビッグサイト/, ['東京ビッグサイト駅', '国際展示場駅']], [/TOYOTA ARENA/i, ['青海駅', '東京テレポート駅']],
  [/国技館/, ['両国駅']], [/GMOアリーナ|さいたまスーパーアリーナ/, ['さいたま新都心駅', '北与野駅']], [/幕張メッセ|幕張イベントホール/, ['海浜幕張駅', '幕張豊砂駅']],
  [/バンテリンドーム/, ['ナゴヤドーム前矢田駅', '大曽根駅']], [/IGアリーナ/, ['名城公園駅']], [/ポートメッセ/, ['金城ふ頭駅']], [/Sky ?Expo/i, ['中部国際空港駅']],
  [/ベルーナドーム/, ['西武球場前駅']], [/京セラドーム/, ['ドーム前千代崎駅', 'ドーム前駅']], [/大阪城ホール/, ['大阪城公園駅', '大阪ビジネスパーク駅']], [/インテックス大阪/, ['中ふ頭駅', 'コスモスクエア駅']], [/甲子園球場/, ['甲子園駅']], [/GLION ARENA/, ['ポートターミナル駅', '貿易センター駅']],
  [/クロコくんホール|ガイシホール/, ['笠寺駅']], [/ワールド記念ホール/, ['市民広場駅']], [/エコパアリーナ/, ['愛野駅']], [/ららアリーナ/, ['南船橋駅', '船橋競馬場駅']], [/Asue ?アリーナ/, ['朝潮橋駅']],
  [/代々木.*第[一1]体育館/, ['原宿駅', '明治神宮前駅']], [/PayPayドーム/, ['唐人町駅']], [/北九州メッセ|西日本総合展示場/, ['小倉駅']], [/プレミストドーム|札幌ドーム/, ['福住駅']],
];
/** 会場のアクセスの案内にある近い駅（2つまで・分からない会場は空） */
export const stationsOf = (venue?: string | null): string[] => STATIONS.find(([re]) => re.test(venue ?? ''))?.[1] ?? [];
type E = { name: string; venue_name?: string | null; prefecture: string; genre_slug?: string; time_text?: string | null; start_date: string; end_date: string; shuttle_info?: string | null; hide_cats?: string | null };
/** 展示場の催し（ライブは除く） */
const isExpo = (e: E) => !hallPage(e) && EXPO_RE.test(e.venue_name ?? '') && isIndoorShow({ genre_slug: e.genre_slug ?? '', venue_name: e.venue_name ?? null, start_date: e.start_date, end_date: e.end_date });
/** 公式にシャトルバスの運行が書かれている（「なし」「未定」だけのもの・主催者がバスを外したページは除く） */
const hasBus = (e: E) => !!e.shuttle_info?.trim() && !/(運行|バス)[^。]{0,8}(ありません|なし|無し|行いません|いたしません)|未定|未確認/.test(e.shuttle_info) && !/shuttle/.test(e.hide_cats ?? '');
export const homeShops = (e: E): string[] => (hallPage(e) || isExpo(e) ? [OUT_SHOP, ...(EXITS[floorOf(e)?.key ?? ''] ?? []).map((x) => exShop(x.name)), ...stationsOf(e.venue_name).map(stShop), ...(hasBus(e) ? [BUS_SHOP] : [])] : []);

const LONG = /RIZIN|格闘|BOXING|ボクシング|プロレス|WRESTLE|フェス|\bFES|COUNTDOWN JAPAN|RADIO CRAZY/i, H = 3600_000;
/** 終わりの時刻が書かれていないときに、帰りの情報に切り替えるまでの時間（開演から）：大晦日の格闘技は7時間・格闘技やフェス4時間半・アメフト2時間半・試合1時間半・公演2時間 */
const afterOf = (e: E) => (/RIZIN/i.test(e.name) ? 7 : LONG.test(e.name) ? 4.5 : /アメフト|ライスボウル/.test(e.name) ? 2.5 : e.genre_slug === 'sports' ? 1.5 : 2);
/**
 * その日の公演の「帰りの時間帯」（[はじめ, おわり] のミリ秒）。公式に終演の時刻があればその30分前から3時間、無ければ開演の2時間後（試合は1時間半後・格闘技やフェスは4時間半後）から。
 * 1日2回公演はそれぞれ（次の開演まで）、続けて行う試合は最後の試合だけ。時刻が分からない日は出さない。画面に「○時ごろ終わる」とは書かない
 */
export function homeWindowsOf(e: E, day: string): [number, number][] {
  if (day < e.start_date || day > e.end_date) return [];
  const { start, end, shows } = showTimes(e.time_text ?? '', day), at = (m: number) => Date.parse(`${day}T00:00:00+09:00`) + m * 60_000;
  // 展示場：いちばん早い終わりの30分前から、いちばん遅い終わりの2時間後まで（時刻が書かれていない日は、出すための目安だけ＝15:30〜20:00。画面には書かない）
  if (isExpo(e)) return end.length ? [[at(Math.min(...end)) - H / 2, at(Math.max(...end)) + 2 * H]] : [[at(15.5 * 60), at(20 * 60)]];
  if (end.length) return end.map((m) => [at(m) - H / 2, at(m) + 2.5 * H]);
  const long = LONG.test(e.name), after = afterOf(e), st = shows ? start : start.slice(-1);
  if (/大相撲/.test(e.name) && !st.length) return noShow(e, day) ? [] : [[at(17.5 * 60), at(20 * 60)]]; // 打ち出しの時刻は公式の文に無い。出すための目安だけ（画面には書かない）
  // 大晦日の年越しライブは、早い時間に始まっても0時までは「公演中」
  if (day.endsWith('12-31') && st.length && /COUNTDOWN|カウントダウン|年越し/i.test(e.name)) { const a = Math.max(at(st[st.length - 1]) + after * H, at(1440)); return [[a, a + 3 * H]]; }
  return st.map((m, i) => [at(m) + after * H, Math.min(at(m) + (after + (long ? 6 : 3)) * H, st[i + 1] === undefined ? Infinity : at(st[i + 1]))] as [number, number]).filter(([a, b]) => a < b);
}
/** その日の公演（始まる時刻・次の開演・公式の終演）。始まる時刻が分からない日・展示場の催しは空（終わる時間を出さない・lib/showEnd.ts） */
export function showsOf(e: E, day: string): Show[] {
  if (!hallPage(e) || day < e.start_date || day > e.end_date) return [];
  const { start, end, shows } = showTimes(e.time_text ?? '', day), at = (m: number) => Date.parse(`${day}T00:00:00+09:00`) + m * 60_000;
  const st = shows ? start : start.slice(-1);
  return st.map((m, i) => { const nx = st[i + 1] ?? m + 14 * 60, o = end.find((x) => x > m && x <= nx); return { start: at(m), next: at(nx), official: o === undefined ? 0 : at(o) }; });
}
/** 開演も終わりも公式に未確認の日（大相撲は目安の時間帯があるので除く）。終わるころが分からないので、「帰り」は来場者が段を押して選ぶ（v31.6） */
export function untimed(e: E, day: string): boolean {
  if (!hallPage(e) || /大相撲/.test(e.name) || day < e.start_date || day > e.end_date || noShow(e, day)) return false;
  const { start, end } = showTimes(e.time_text ?? '', day);
  return !start.length && !end.length;
}
/** 昨日の公演（終わりが0時をすぎるもの）と今日の公演。free＝時刻が未確認の日も、昼の12時から帰りの投稿を受け付ける（自動の切り替え・X の文・トップの表示には使わない） */
export const homeWindows = (e: E, now = Date.now(), free = false): [number, number][] => {
  if (!homeShops(e).length) return [];
  const t = todayJST(now), t0 = Date.parse(`${t}T00:00:00+09:00`);
  return [...[addDays(t, -1), t].flatMap((d) => homeWindowsOf(e, d)), ...(free && untimed(e, t) ? [[t0 + 12 * H, t0 + 24 * H] as [number, number]] : [])].filter(([, b]) => b > now);
};

/**
 * 年越しライブなど、公演が0時をすぎて続くとき（期間の途中の日も）：帰りの時間帯が終わるまでは、まだ「開催中（その日）」として扱う（ページを「終了しました」にしない・投稿も受け付ける）。
 * それ以外は null
 */
export function lateDay(e: E, now = Date.now()): string | null {
  const y = addDays(todayJST(now), -1);
  return y >= e.start_date && y <= e.end_date && hallPage(e) && homeWindowsOf(e, y).some(([, b]) => now < b && b > Date.parse(`${todayJST(now)}T00:00:00+09:00`)) ? y : null;
}
export const showDay = (e: E) => lateDay(e) ?? todayJST();
/** 残りの日に公演が無い（COUNTDOWN JAPAN の 1/1＝明け方に終わっている、など）。ライブ・試合のページだけ */
function doneEarly(e: E): boolean {
  if (!hallPage(e)) return false;
  let d = todayJST();
  if (d <= e.start_date || d > e.end_date) return false;
  for (; d <= e.end_date; d = addDays(d, 1)) if (!noShow(e, d)) return false;
  return true;
}
export const isOver = (e: E) => (isEnded(e.end_date) || doneEarly(e)) && !lateDay(e);
export const isOn = (e: E) => isOngoing(e.start_date, e.end_date, showDay(e)) && !isOver(e);
/** 期間の途中の、公演の無い日（休演日）。次の公演の日も */
export function restDay(e: E): { next: string } | null {
  const d = showDay(e);
  if (!hallPage(e) || d < e.start_date || d > e.end_date || !noShow(e, d)) return null;
  for (let n = addDays(d, 1); n <= e.end_date; n = addDays(n, 1)) if (!noShow(e, n)) return { next: n };
  return null;
}
