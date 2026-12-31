import { addDays, isEnded, isOngoing, todayJST } from './dates';
import { showTimes } from './gateFirst';
import { floorOf, hallPage } from './hall';
import { EXITS } from './venueExits';
import { EXPO_RE, isIndoorShow } from './goods';
import { exShop, OUT_SHOP, stShop } from './homeShop';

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
  [/京セラドーム/, ['ドーム前千代崎駅', 'ドーム前駅']], [/大阪城ホール/, ['大阪城公園駅', '大阪ビジネスパーク駅']], [/インテックス大阪/, ['中ふ頭駅', 'コスモスクエア駅']], [/甲子園球場/, ['甲子園駅']], [/GLION ARENA/, ['ポートターミナル駅', '貿易センター駅']],
  [/PayPayドーム/, ['唐人町駅']], [/北九州メッセ|西日本総合展示場/, ['小倉駅']], [/プレミストドーム|札幌ドーム/, ['福住駅']],
];
type E = { name: string; venue_name?: string | null; prefecture: string; genre_slug?: string; time_text?: string | null; start_date: string; end_date: string };
/** 展示場の催し（ライブは除く） */
const isExpo = (e: E) => !hallPage(e) && EXPO_RE.test(e.venue_name ?? '') && isIndoorShow({ genre_slug: e.genre_slug ?? '', venue_name: e.venue_name ?? null, start_date: e.start_date, end_date: e.end_date });
export const homeShops = (e: E): string[] => (hallPage(e) || isExpo(e) ? [OUT_SHOP, ...(EXITS[floorOf(e)?.key ?? ''] ?? []).map((x) => exShop(x.name)), ...(STATIONS.find(([re]) => re.test(e.venue_name ?? ''))?.[1] ?? []).map(stShop)] : []);

const LONG = /RIZIN|格闘|BOXING|ボクシング|プロレス|WRESTLE|フェス|\bFES|COUNTDOWN JAPAN|RADIO CRAZY/i, H = 3600_000;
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
  const long = LONG.test(e.name), after = long ? 4.5 : e.genre_slug === 'sports' ? 1.5 : 2, st = shows ? start : start.slice(-1);
  return st.map((m, i) => [at(m) + after * H, Math.min(at(m) + (after + (long ? 6 : 3)) * H, st[i + 1] === undefined ? Infinity : at(st[i + 1]))] as [number, number]).filter(([a, b]) => a < b);
}
/** 昨日の公演（終わりが0時をすぎるもの）と今日の公演 */
export const homeWindows = (e: E, now = Date.now()): [number, number][] => (homeShops(e).length ? [addDays(todayJST(now), -1), todayJST(now)].flatMap((d) => homeWindowsOf(e, d)).filter(([, b]) => b > now) : []);

/**
 * 年越しライブなど、最終日の公演が0時をすぎて続くとき：帰りの時間帯が終わるまでは、まだ「開催中（その日）」として扱う（ページを「終了しました」にしない・投稿も受け付ける）。
 * それ以外は null
 */
export function lateDay(e: E, now = Date.now()): string | null {
  const y = addDays(todayJST(now), -1);
  return e.end_date === y && hallPage(e) && homeWindowsOf(e, y).some(([, b]) => now < b && b > Date.parse(`${todayJST(now)}T00:00:00+09:00`)) ? y : null;
}
export const showDay = (e: E) => lateDay(e) ?? todayJST();
export const isOver = (e: E) => isEnded(e.end_date) && !lateDay(e);
export const isOn = (e: E) => isOngoing(e.start_date, e.end_date, showDay(e));
