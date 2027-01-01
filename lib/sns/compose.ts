import { goodsShops, goodsTags, hasGoods, isPickup, sameAct, type GoodsReport } from '../goods';
import { END_SHOP, endOf, hmOf } from '../showEnd';
import { queueFor } from '../queues';
import { gateWindows, noShow, showTimes, startsSoon } from '../gateFirst';
import { RUSH_FIRST, shrineRank } from '../indexRank';
import { homeNow, phaseAt } from '../livePhase';
import { floorsOff } from '../venueFloor';
import { floorOf, hallPage, isHallGenre, lockersOf } from '../hall';
import { homeShops, homeWindowsOf, isOver, showsOf } from '../homeward';
import { isLockerShop, lockerName } from '../lockers';
import { withSex } from '../toiletSex';
import { isDayOff } from '../holidays';
import { spanDays, yearEndWindow } from '../priority';
import 'server-only';
import { prayTips } from '../prayTime';
import crypto from 'node:crypto';
import { q } from '../db';
import { addDays, todayJST } from '../dates';
import { FRESH_MIN, clockTime } from '../freshness';
import { cleanTag, hashtagsFor, OFFICIAL_TAG } from '../hashtags';
import { cutVenue, liveTags } from '../liveTags';
import { composePost, xLength } from '../share';
import { consensus } from '../consensus';
import { siteUrl } from '../site';
import { hiddenCats } from '../hideCats';
import { BIG_EVENT_SQL } from '../tempFacilities';

/**
 * SNS投稿の下書きを作る（AIは使わず決まった型で作る：実際のデータ以外が入らない・費用がかからない）。
 * 種類：pre（前日案内）／ today（当日案内）／ live（現地の投稿）／ status（中止・延期）
 * 同じ下書きは二度作らない（dedupe_key がDBで一意）。取り消した下書きも同じキーで残るので、作り直されない。
 */
export type SnsKind = 'pre' | 'today' | 'live' | 'status' | 'new' | 'gate' | 'home' | 'end' | 'again'; // end＝終わった時間を教えてもらうお願い（2027-01-01）。 // again＝よく見られているので、もう一度（2026-12-31）。 home＝ライブ・試合の終わるころ（2026-12-31）。 gate＝ライブ・試合の入場の1時間前（2026-12-29）。 new＝ページを作ったお知らせ（2日で取り消し・2026-12）
export const KIND_LABEL: Record<SnsKind, string> = { pre: '前日案内', today: '当日案内', live: '現地の投稿', status: '中止・延期', new: 'ページのお知らせ', gate: '入場1時間前', home: '終わるころ', end: '終わった時間', again: 'もう一度' };

type Ev = {
  id: number; slug: string; name: string; prefecture: string; start_date: string; end_date: string; status: string; hashtags: string;
  genre_slug: string; venue_name: string | null; hide_cats: string; time_text: string; notice: string; police?: number; goods_on?: number; goods_shops?: string; parking_info: string; shuttle_info: string; traffic_info: string; toilet_info: string; food_info: string; crowd_info?: string;
};
export type Draft = { event_id: number; kind: SnsKind; text: string; dedupe_key: string; snapshot: string };

const EV_SELECT = `SELECT e.id, e.slug, e.name, e.prefecture, e.start_date, e.end_date, e.status, e.hashtags, g.slug AS genre_slug, e.venue_name, e.hide_cats, e.time_text, e.notice, e.police, e.goods_on, e.goods_shops,
  e.parking_info, e.shuttle_info, e.traffic_info, e.toilet_info, e.food_info, e.crowd_info
  FROM events e JOIN genres g ON g.id = e.genre_id WHERE e.published = 1 AND e.is_sample = 0`;

/** 主催者のお知らせで、その日が中止・終了になっているものは「開催」の下書きを作らない（2026-12） */
const notStopped = (day: string) => `(e.official = 0 OR COALESCE((SELECT n.state FROM org_notices n WHERE n.event_id = e.id AND n.day = ${day} AND n.canceled = 0 ORDER BY n.id DESC LIMIT 1), '') NOT IN ('cancel', 'end'))`;

/** タグは3個まで（日本語は1文字が2文字分になるため本文を優先）：#イベナウ・イベント名・状況 */
function tags(e: Ev, ctx: 'tomorrow' | 'today' | 'live' | 'default') {
  if (liveTags(e.name).length) return goodsTags({ ...e, venue_name: e.venue_name ?? '' }); // ライブは名前・略称・ファンの呼び名
  const nameTag = cleanTag(e.name.replace(/[【［\[].*?[】］\]]/g, ''));
  const rest = hashtagsFor({ ...e }, ctx).filter((t) => t !== OFFICIAL_TAG);
  return [OFFICIAL_TAG, ...(nameTag ? [nameTag] : []), ...rest].filter((t, i, a) => a.indexOf(t) === i).slice(0, 3);
}
// d＝月日：X は同じURLの画像を何日も覚えたままにする（前の会場の写真＝野球が出た）ので、日ごとにURLを変えて読み直してもらう（2026-12-31）
const link = (e: Ev, ref: string) => `${siteUrl()}/events/${e.slug}?ref=${ref}&d=${todayJST().slice(5).replace('-', '')}`;
/** 下書きの長さの上限（X の無料アカウントの上限は 280。全角2・URL 23 で数える） */
export const DRAFT_LIMIT = 278;
const post = (lines: string[], url: string, t: string[]) => composePost(lines, url, t, 240);

/** 見出し：【名前｜会場】（名前の中の会場名・「公演」は外してくり返さない。会場が分からない・長い・名前に入っているときは名前だけ） */
export function headOf(e: Pick<Ev, 'name' | 'venue_name'>): string {
  const full = (e.venue_name ?? '').trim(), v = full.replace(/\s*（[^）]*）.*$/, '').replace(/\s*第\d展示館$/, '').trim();
  if (!v) return `【${e.name}】`;
  const same = (x: string) => x.length >= 3 && (full.includes(x) || x.includes(v));
  let n = e.name.replace(/\s*（([^）]+)）\s*$/, (m, x: string) => (same(x) ? '' : m));
  const c = cutVenue(n.replace(/公演$/, '').trim());
  const tail = n.match(/^(.+?)[ 　]([^ 　]+(?:[ 　](?:Hall|TOKYO|KOBE|ARENA))*)公演$/);
  if (/公演$/.test(n) && n.replace(/公演$/, '').trim().endsWith(v)) n = n.replace(/公演$/, '').trim().slice(0, -v.length).trim();
  else if (/公演$/.test(n) && c !== n.replace(/公演$/, '').trim()) n = c;
  else if (tail && same(tail[2])) n = tail[1];
  n = n.trim() || e.name;
  return n.includes(v) || v.length > 16 || /[、・]|ほか|各所|周辺/.test(v) ? `【${e.name}】` : `【${n}｜${v}】`;
}
/** 「本日21:45開演！」：公式の開催時間に「開演」があり、まだ始まっていないときだけ時刻を書く。開場も分かれば一緒に */
function whenLine(e: Ev, day: string, word: '本日' | '明日', nowMs = Date.now()): string {
  const s = showTimes(e.time_text ?? '', day), t0 = Date.parse(`${day}T00:00:00+09:00`), f = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
  const ahead = (m: number) => t0 + m * 60_000 > nowMs, start = s.start.filter(ahead), open = s.open.filter(ahead);
  if (!s.shows || !start.length || start.length > 3) return word === '本日' && e.start_date < day ? '開催中！' : `${word}開催！`;
  return `${word}${start.length === 1 && open.length === 1 && open[0] < start[0] ? `${f(open[0])}開場・` : ''}${start.map(f).join('・')}開演！`;
}
/** その日の何番目かで文を変える番号。次の日は1つずれる */
const turn = (day: string, n: number, len: number) => (Math.floor(Date.parse(day) / 86400_000) + n) % len;

/**
 * X の案内の文（運営者の見本・2026-12-31・v27.6）。どの種類の下書きも、これを使う：
 * 【名前｜会場】／（空行）本日○時開演！／（空行）だれに向けた文か・何ができるか／（空行）呼びかけ／URL・タグ。
 * 同じ文が続かないよう6通り。長いときは、タグを全部残せる短い言い方 → タグを3つに → 「〜方へ。」を外す、の順で収める。
 */
function together(e: Ev, i: number, o: { when: string; to: string; see: string; tell: string; who?: string; tags: string[] }): string {
  const who = o.who ?? '参加者';
  const long = [`${o.see}など、${who}同士でリアルタイムに情報を共有できます！`, `${o.see.replace(/の混雑状況$/, '')}の「いま」を、${who}同士でリアルタイムに共有できます！`, `${o.see}がリアルタイムにわかる、${who}同士の共有ページです！`][i % 3];
  const short = `${o.see}を、${who}同士で共有できます！`;
  const call = i % 2 ? `${o.tell}、次の人に教えてあげよう！` : '現地の状況を投稿して、みんなで共有しよう！';
  const url = link(e, 'x_auto'), head = headOf(e), all = o.tags.length;
  const make = (body: string, to: string, call: string, n: number) => `${head}\n\n${o.when}\n\n${to ? `${to}\n` : ''}${body}\n\n${call}\n${url}\n${o.tags.slice(0, n).join(' ')}`;
  const c2 = i % 2 ? call : 'みんなで共有しよう！';
  const tries = [...(i % 2 ? [] : [make(long, o.to, '現地の状況を投稿して、みんなで情報を共有しよう！', all)]), make(long, o.to, call, all), make(short, o.to, call, all), make(short, o.to, call, 3), make(short, o.to, c2, 3), make(short, '', c2, 3), make(short, '', c2, 2)];
  return tries.find((x) => xLength(x) <= DRAFT_LIMIT) ?? composePost([head, o.when, short, c2], url, o.tags.slice(0, 2), DRAFT_LIMIT);
}

/** 公式情報があるものだけを「まとめています」と書く（無いものを書くと誤解させるため） */
function topics(e: Ev) {
  return [e.parking_info && '駐車場', e.shuttle_info && 'シャトルバス', e.traffic_info && '交通規制', e.toilet_info && 'トイレ'].filter(Boolean) as string[];
}

/** 車で来られない・駐車場が無いと公式が案内しているもの（駐車場をすすめない） */
export const noCar = (e: Pick<Ev, 'notice' | 'parking_info'>) => /(駐車場はありません|駐車場(は|が)?(ない|無い|なし|無し)|駐車場はなく|(車|バイク)[^／。]*(お断り|禁止|控え|遠慮|できません))/.test(`${e.notice}／${e.parking_info}`);
/** 初詣の2行目（「本日開催！」はおかしいので、日に合わせた言い方に・2026-12-31） */
function hatsuLine(on: string, tomorrow: boolean): string {
  const d = on.slice(5);
  if (d === '01-01') return tomorrow ? 'いよいよ明日は元日！' : 'あけましておめでとうございます！';
  if (d === '12-31') return tomorrow ? '明日は大晦日！' : '今日は大晦日！';
  return d === '01-02' || d === '01-03' ? `${tomorrow ? '明日' : '今日'}は1月${Number(d.slice(3))}日、三が日！` : '初詣はこれから！';
}
/** 花火・祭りなど1日だけの催し：開催時間の文が「19:30〜」のように1つの時刻で始まるときだけ「本日19:30から！」 */
function fromLine(e: Ev, on: string, word: '本日' | '明日', nowMs = Date.now()): string {
  const s = showTimes(e.time_text ?? '', on), m = s.start[0];
  const lead = (e.time_text ?? '').normalize('NFKC').trim().match(/^(\d{1,2}):(\d{2})\s*(?:[〜～~\-－ー]|から|$)/);
  if (e.start_date !== e.end_date || s.shows || s.open.length || s.start.length !== 1 || !lead || Number(lead[1]) * 60 + Number(lead[2]) !== m || Date.parse(`${on}T00:00:00+09:00`) + m * 60_000 <= nowMs) return whenLine(e, on, word, nowMs);
  return `${word}${lead[1]}:${lead[2]}から！`;
}
/** 初詣・十日えびすなど：混みやすい時間・狙いめを入れた文（公式の案内 → 無ければ一般的な目安・運営者の依頼 2027-01-01・v29.1）。入れるものが無い・長すぎるときは null */
function prayText(e: Ev, tomorrow: boolean, today: string, n: number): string | null {
  const i = turn(today, n, 6), tips = prayTips(e, today, i), on = tomorrow ? addDays(today, 1) : today, url = link(e, 'x_auto'), tg = tags(e, tomorrow ? 'tomorrow' : 'today');
  const when = /初詣/.test(e.name) ? hatsuLine(on, tomorrow) : tomorrow ? 'いよいよ明日！' : e.time_text ? fromLine(e, on, '本日') : '本日開催！';
  const see = [`参拝・お守りの列や屋台の混雑も、「いま」を参拝者同士で共有できます！`, `参拝・お守りの列、屋台の混雑の「いま」を、参拝者同士で知らせ合えます！`][i % 2];
  const call = i % 2 ? '着いたら、次の人に教えてあげよう！' : '現地の状況を投稿して、みんなで共有しよう！';
  const make = (tip: string, w: boolean, c: boolean, k: number) => `${headOf(e)}\n\n${w ? `${when}\n\n` : ''}${tip}\n\n${see}${c ? `\n${call}` : ''}\n${url}\n${tg.slice(0, k).join(' ')}`;
  return tips.flatMap((t) => [make(t, true, true, 3), make(t, true, false, 3), make(t, false, true, 3), make(t, false, false, 3), make(t, false, false, 2)]).find((x) => xLength(x) <= DRAFT_LIMIT) ?? null;
}
/**
 * 前日の案内（運営者の見本 2026-12-31）：【名前】→「いよいよ明日開催！」→「○○などの情報をまとめています。」→「当日は来場者が投稿する、グッズ列・入場列などの混雑情報も確認できます！」
 * 書くのは、そのページに本当に載っているものだけ（ライブ・試合のページに駐車場は載せていない）。off＝館内図を消してある会場
 */
export function preText(e: Ev, today: string, n = 0, off: Set<string> = new Set()): string {
  const pt = prayText(e, true, today, n);
  if (pt) return pt;
  const v = { ...e, venue_name: e.venue_name ?? '' }, hide = hiddenCats(e.hide_cats), on = addDays(today, 1), i = turn(today, n, 3);
  const hall = hallPage(v), f = floorOf(v), wc = !hide.has('toilet') && (hall ? !!f && !off.has(f.key) : true), line = queueFor(e);
  const shops = goodsShops(e.goods_shops), goods = hasGoods(v) && (shops.length && shops.every(isPickup) ? 'グッズ受け取り列' : 'グッズ列');
  const info = (hall ? [wc && '館内トイレの場所', !!lockersOf(v)?.places.length && 'コインロッカー', !!e.time_text && '開演時間'.replace('開演', /開演/.test(e.time_text) ? '開演' : '開催')]
    : [!noCar(e) && '駐車場', !hide.has('shuttle') && !!e.shuttle_info && 'シャトルバス', !!e.traffic_info && '交通規制', wc && 'トイレ']).filter(Boolean) as string[];
  const lines = [goods, line === 'gate' && '入場列', line === 'pray' && '参拝列', hall ? wc && 'トイレ列' : !goods && !line ? '' : wc && 'トイレ'].filter(Boolean) as string[];
  const see = lines.join('・') || '現地';
  const when = /初詣/.test(e.name) ? hatsuLine(on, true) : e.start_date === on ? 'いよいよ明日開催！' : e.end_date === on ? '明日、最終日！' : '明日開催！';
  const sum = `${info.join('・') || '会場'}などの情報をまとめています。`;
  const live = [`当日は来場者が投稿する、${see}の混雑情報も確認できます！`.replace('、現地の', '現地の'), `当日は、${see}の混み具合を来場者の投稿で確認できます！`, `${see}の「いま」も、当日は来場者の投稿でわかります！`][i];
  const url = link(e, 'x_auto'), head = v.venue_name && e.name.includes(v.venue_name.replace(/\s*（[^）]*）.*$/, '')) ? `【${e.name}】` : headOf(e);
  const tg = line === 'gate' ? goodsTags(v) : tags(e, 'tomorrow');
  const make = (s: string, k: number) => `${head}\n\n${when}\n\n${s}${live}\n${url}\n${tg.slice(0, k).join(' ')}`;
  return [make(`${sum}\n`, 5), make(`${sum}\n`, 3), make(`${sum}\n`, 2), make('', 3)].find((x) => xLength(x) <= DRAFT_LIMIT) ?? composePost([head, when, live], url, tg.slice(0, 2), DRAFT_LIMIT);
}
/** ふつうのイベント（花火・祭り・初詣など）の案内。n＝その日の何件目か */
function guideText(e: Ev, ctx: 'tomorrow' | 'today', day: string, n: number) {
  const pt = prayText(e, ctx === 'tomorrow', day, n);
  if (pt) return pt;
  const pray = queueFor(e) === 'pray', wc = !hiddenCats(e.hide_cats).has('toilet');
  const what = [pray && '参拝列', !noCar(e) && '駐車場', wc && 'トイレ'].filter(Boolean) as string[];
  const see = (what.length > 2 ? `${what[0]}や${what.slice(1).join('・')}` : what.join('や') || '会場まわり') + 'の混雑状況';
  const tm = ctx === 'tomorrow', on = tm ? addDays(day, 1) : day, hatsu = /初詣/.test(e.name), go = hatsu ? '初詣' : pray ? '参拝' : '会場';
  return together(e, turn(day, n, 6), { when: hatsu ? hatsuLine(on, tm) : fromLine(e, on, tm ? '明日' : '本日'), see, tell: '着いたら', who: pray ? '参拝者' : undefined, tags: tags(e, ctx),
    to: `${tm ? '明日、' : 'これから'}${go}に行く方へ。` });
}

/**
 * フェス・大きな展示場の催し（2〜8日間）は、開催中に毎日1回、来場者に投稿を呼びかける下書きを作る
 * （運営者の依頼 2026-12-26：COUNTDOWN JAPAN・RADIO CRAZY が X からよく見られたため）。屋内の歌手のツアー・長い催しは入らない
 */
const FEST_RE = /(ROCK|ロック(フェス|・?イン)|音楽フェス|ミュージックフェス|MUSIC FES|COUNTDOWN JAPAN|RADIO CRAZY|SUMMER SONIC|サマーソニック|LOVE SHOWER|MONSTER baSH|WILD BUNCH|京都大作戦|コミックマーケット)/i;
const EXPO_HALL_RE = /(幕張メッセ|ビッグサイト|東京国際展示場|インテックス大阪|ポートメッセ|Sky ?Expo|パシフィコ横浜|マリンメッセ|ツインメッセ|北九州メッセ)/i;
/** 開催時間の文に、その日が休みと書かれているか（「12/28は休演日」「28日（月）休み」） */
export function closedOn(time: string | null | undefined, day: string): boolean {
  const m = Number(day.slice(5, 7)), d = Number(day.slice(8, 10));
  return new RegExp(`(?<![0-9])(${m}/${d}|${m}月${d}日|(?<!月)${d}日)(?![0-9])\\s*([（(][^）)]*[）)])?\\s*(は|：|:)?\\s*(休演|休み|休業|休館|休場|お休み|開催なし|中休み)`).test((time ?? '').normalize('NFKC'));
}
const FEST_MARK = '{"fest":1}'; // 下書きの印（中身は JSON として読まれる）
export const PRE_LIVE_DAILY = 15; // 前の日の夕方に作る、明日のライブ・試合の案内の上限
export const FEST_DAILY = 6; // 1日に作る呼びかけの上限（ほかの案内の数には入れない・全体の40件には入れる）
export function isFest(e: Pick<Ev, 'name' | 'genre_slug' | 'venue_name' | 'time_text' | 'start_date' | 'end_date' | 'goods_on' | 'goods_shops'>, today: string): boolean {
  const days = spanDays(e.start_date, e.end_date);
  const goods = hasGoods({ ...e, venue_name: e.venue_name ?? '' }); // 1日だけのライブ・試合も、グッズの列の呼びかけを出す（2026-12-28）
  if ((days < 2 && !goods) || days > 8 || today < e.start_date || today > e.end_date) return false;
  // 年越しの催しの元日は、明け方に終わっているので出さない
  if (today === e.end_date && today.slice(5) === '01-01') return false;
  // 期間の途中の休み（「12/28は休演日」など）は出さない
  if (closedOn(e.time_text, today)) return false;
  return goods || FEST_RE.test(e.name) || EXPO_HALL_RE.test(e.venue_name ?? '');
}
/** X でそのまま通じる短いタグ（イベント名のタグは長くて使われないため）。無ければイベント名のタグ */
const SHORT_TAG: [RegExp, string][] = [[/RADIO CRAZY/i, '#RADIOCRAZY'], [/コミックマーケット/, '#コミケ']];
/** n：その日の何件目か（同じ日に同じ文を並べない。2つずつずらすので、次の日に順番が1つ変わっても前日と同じ文にならない） */
export function festText(e: Ev, today: string, n = 0) {
  const last = today === e.end_date;
  const wc = !hiddenCats(e.hide_cats).has('toilet');
  const goods = hasGoods({ ...e, venue_name: e.venue_name ?? '' });
  const see = (goods ? (wc ? 'グッズ列やトイレ列' : 'グッズ列') : wc ? 'トイレ列' : '駐車場') + 'の混雑状況';
  const cdj = e.name.match(/COUNTDOWN JAPAN\s*(\d\d)\/(\d\d)/i); // 毎年変わる：26/27 → #CDJ2627
  const tag = cdj ? `#CDJ${cdj[1]}${cdj[2]}` : SHORT_TAG.find(([re]) => re.test(e.name))?.[1];
  const w = whenLine(e, today, '本日');
  return together(e, turn(today, n * 2 + (n % 2), 6), { when: last && w === '開催中！' ? '本日最終日！' : w, to: 'これから会場に行く方へ。', see, tell: '並んだら',
    tags: tag ? [OFFICIAL_TAG, tag] : liveTags(e.name).length ? tags(e, 'today') : tags(e, 'today').slice(0, 2) });
}

/**
 * ライブ・試合の「入場の1時間前」の案内（運営者の依頼 2026-12-29）：入場の列とグッズの列がわかる、という内容。
 * 開場の時刻は公式の開催時間に書かれているときだけ文に出す。開演だけのときは、開演の1時間前を入場の目安として作る時刻だけに使う。
 * 時刻が分からない日は作らない。朝10時より前の入場は、朝の呼びかけと続けて同じ内容になるので作らない。
 */
export const GATE_DAILY = 8;
export function gateTime(e: Pick<Ev, 'name' | 'genre_slug' | 'venue_name' | 'time_text' | 'start_date' | 'end_date'>, day: string): { at: number; open: string } | null {
  if (!['music', 'sports'].includes(e.genre_slug) || queueFor(e) !== 'gate' || day < e.start_date || day > e.end_date || closedOn(e.time_text, day)) return null;
  const { open, start } = showTimes(e.time_text ?? '', day);
  const m = open[0] !== undefined && (start[0] === undefined || open[0] <= start[0]) ? open[0] : start[0] !== undefined ? start[0] - 60 : undefined;
  if (m === undefined || m < 600) return null;
  return { at: Date.parse(`${day}T00:00:00+09:00`) + m * 60_000, open: m === open[0] ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}` : '' };
}
export function gateText(e: Ev, today: string, open: string, n = 0) {
  const goods = hasGoods({ ...e, venue_name: e.venue_name ?? '' }), shops = goodsShops(e.goods_shops);
  const see = `入場列${goods ? (shops.length && shops.every(isPickup) ? 'やグッズ受け取り列' : 'やグッズ列') : ''}の混雑状況`;
  const cdj = e.name.match(/COUNTDOWN JAPAN\s*(\d\d)\/(\d\d)/i);
  const tag = cdj ? `#CDJ${cdj[1]}${cdj[2]}` : SHORT_TAG.find(([re]) => re.test(e.name))?.[1];
  const w = whenLine(e, today, '本日');
  return together(e, turn(today, n, 6), { when: open && !/開演/.test(w) ? `本日${open}開場！` : w, to: 'これから会場に行く方へ。', see, tell: '並んだら', tags: tag ? [OFFICIAL_TAG, tag] : goodsTags({ ...e, venue_name: e.venue_name ?? '' }) });
}
/** 今日の「入場の1時間前」の予定（スマホの管理ページに、いつできるかを出す） */
export async function gatePlan(today = todayJST()): Promise<{ e: Ev; at: number; open: string }[]> {
  const rows = await q<Ev>(`${EV_SELECT} AND e.status = 'scheduled' AND ${notStopped('$1')} AND e.start_date <= $1 AND e.end_date >= $1`, [today]);
  const list = rows.flatMap((e) => { const g = gateTime(e, today); return g ? [{ e, ...g }] : []; });
  if (list.length <= GATE_DAILY) return list.sort((a, b) => a.at - b.at);
  const top = new Set((await scoreEvents(list.map((x) => x.e))).slice(0, GATE_DAILY).map((x) => x.e.id)); // 多い日は、大きいもの・よく見られているものから
  return list.filter((x) => top.has(x.e.id)).sort((a, b) => a.at - b.at);
}

/**
 * ライブ・試合の「終わるころ」の案内（運営者の依頼 2026-12-31）：帰りの駅と出口の混雑がわかる、という内容。ページが「帰り」に切り替わる時刻（lib/homeward.ts）に合わせる。
 * 終わりの時刻は公式に無いことが多いので、文に「○時に終わる」とは書かない。1日2回公演はそれぞれ・年越しライブは0時をすぎてから
 */
export const HOME_DAILY = 8;
/** ライブ・コンサート・舞台（試合以外）：「前日・当日・終了後」の3回をセットで必ず出す（運営者の依頼 2027-01-01・v32.3） */
const isLiveX = (e: Ev) => e.genre_slug !== 'sports' && hallPage({ ...e, venue_name: e.venue_name ?? '' });
export function homeText(e: Ev, day: string, n = 0) {
  const st = homeShops({ ...e, venue_name: e.venue_name ?? '' }).filter((s) => s.startsWith('q:st:')).map((s) => s.slice(5));
  const see = `${st.length ? `${st.join('・')}や` : ''}会場の出口の混雑状況`;
  return together(e, turn(day, n, 6), { when: '帰りの混雑情報はこちら！', to: 'これから帰る方へ。', see, tell: '先に出たら', tags: goodsTags({ ...e, venue_name: e.venue_name ?? '' }) });
}
/** 「終わるころ」の予定（at＝ページが「帰り」に切り替わる時刻）。昨日始まって0時をすぎるものも */
export async function homePlan(today = todayJST(), everyLive = false): Promise<{ e: Ev; at: number; to: number; day: string }[]> {
  const y = addDays(today, -1), t0 = Date.parse(`${today}T00:00:00+09:00`);
  const rows = await q<Ev>(`${EV_SELECT} AND e.status = 'scheduled' AND e.start_date <= $1 AND e.end_date >= $2`, [today, y]);
  const stopped = new Set((await q<{ id: number; day: string }>(`SELECT e.id, d.day FROM events e CROSS JOIN (VALUES ($1::text), ($2::text)) AS d(day) WHERE e.official = 1 AND NOT ${notStopped('d.day')}`, [today, y])).map((r) => `${r.id}:${r.day}`));
  const list = rows.filter((e) => hallPage({ ...e, venue_name: e.venue_name ?? '' })).flatMap((e) => [y, today].filter((d) => !closedOn(e.time_text, d) && !stopped.has(`${e.id}:${d}`))
    .flatMap((day) => homeWindowsOf({ ...e, venue_name: e.venue_name ?? '' }, day).filter(([a]) => a >= t0 && a < t0 + 30 * 3600_000).map(([at, to]) => ({ e, at, to, day })))).sort((a, b) => a.at - b.at);
  const ids = [...new Map(list.map((x) => [x.e.id, x.e])).values()];
  if (ids.length <= HOME_DAILY) return list;
  const top = new Set((await scoreEvents(ids)).slice(0, HOME_DAILY).map((x) => x.e.id));
  return list.filter((x) => top.has(x.e.id) || (everyLive && isLiveX(x.e)));
}

/**
 * ライブ・試合の「終わった時間」を教えてもらうお願い（運営者の依頼 2027-01-01・v32.2）：公演ごとに1回。だれかが終わった時間を投稿したらすぐ、
 * 投稿がまだ無ければ、公式の終演時刻か、ページが「帰り」に切り替わって45分たったころ（＝公演は開演から2時間45分）に作る。
 * 本当に終わったかは分からないので「終わりました」とは書かない。来場者の投稿があるときだけ、その時刻と人数を書く（1人なら「合っていますか？」）。
 */
export async function endInfo(e: Ev, day: string, at: number): Promise<{ official: number; got: { at: number; n: number } | null } | null> {
  const s = showsOf({ ...e, venue_name: e.venue_name ?? '' }, day).filter((x) => x.start < at).pop();
  if (!s) return null;
  const list = (await q<GoodsReport>("SELECT id, shop, value, people, created_at, client_id AS who FROM goods_reports WHERE event_id = $1 AND shop = $2 AND hidden = 0 AND created_at >= $3", [e.id, END_SHOP, s.start]))
    .map((x) => ({ ...x, people: Number(x.people), created_at: Number(x.created_at) }));
  return { official: s.official, got: endOf(list, s) };
}
export function endText(e: Ev, got: { at: number; n: number } | null): string {
  const w = e.genre_slug === 'sports' ? '試合' : '公演', head = headOf(e), url = link(e, 'x_auto'), t = goodsTags({ ...e, venue_name: e.venue_name ?? '' });
  // 終わった時間のほか、帰りの駅・シャトルバス（運行の案内があるときだけ）・出口の混雑も（運営者の依頼 2027-01-01・v32.6）
  const all = homeShops({ ...e, venue_name: e.venue_name ?? '' }), st = [...all.filter((s) => s.startsWith('q:st:')).map((s) => s.slice(5)), '出口'], spots = st.length > 3 ? [st[0], ...st.slice(-2)] : st;
  const at = spots.join('・'), use = '次に行く人・これから帰る人の参考になります。', thanks = 'ご協力よろしくお願い致します。';
  const [top, ask] = got && got.n > 1 ? [`終わった時間は ${hmOf(got.at)}ごろ（来場者${got.n}人の投稿）`, `${at}の混雑も教えてください🙇‍♂️\nページで押すだけです。`]
    : got ? [`${w}に行かれた方へ。\n「${hmOf(got.at)}ごろ終わった」と投稿がありました`, `合っているかと、${at}の混雑を教えてください🙇‍♂️`]
    : [`${w}に行かれた方へ。\n終わった時間を教えてください🙇‍♂️`, `${at}の混雑も、ページで押すだけです。`]; // 運営者の見本（2027-01-01）
  const make = (rest: string[], k: number) => [head, top, '', ask, ...rest, url, t.slice(0, k).join(' ')].join('\n');
  return [make([use, thanks], 5), make([use, thanks], 3), make([use], 3), make([thanks], 3), make([thanks], 2), make([], 2)].find((x) => xLength(x) <= DRAFT_LIMIT) ?? composePost([head, top, ask], url, t.slice(0, 2), DRAFT_LIMIT);
}

function statusText(e: Ev) {
  const label = e.status === 'canceled' ? '開催中止' : '延期';
  return post([
    `【${e.name}｜${label}】`,
    `${label}の情報を掲載しました。最新情報は必ず公式サイトでご確認ください。`,
  ], link(e, 'x_auto'), tags(e, 'default'));
}

/** グッズ売り場の列の投稿も、現地の投稿として並べる（地点の番号は重ならないようにマイナス） */
const GOODS_REPS = `UNION ALL SELECT -1 - ABS(hashtext(shop) % 1000000) - CASE WHEN value = 'soldout' THEN 2000000 ELSE 0 END AS spot_id, CASE WHEN shop LIKE 'lk:%' THEN shop WHEN shop = 'q:gate' THEN '入場の列' WHEN shop = 'q:pray' THEN '参拝の列' WHEN shop = 'q:amulet' THEN 'お守りの列' WHEN shop = 'q:stall' THEN '屋台の混雑' WHEN shop = 'q:out' THEN '会場の出口' WHEN shop LIKE 'q:out:%' THEN '会場の出口（' || substr(shop, 7) || '）' WHEN shop LIKE 'q:st:%' THEN '帰りの' || substr(shop, 6) ELSE CASE WHEN shop ~ '受け?取' THEN 'グッズ' ELSE 'グッズ売り場' END || CASE WHEN shop = '' THEN '' ELSE '（' || shop || '）' END END, value,
  CASE WHEN shop LIKE 'q:out%' THEN CASE value WHEN 'none' THEN 'すぐ出られる' WHEN 'some' THEN '少し待つ' ELSE 'かなり待つ' END WHEN shop LIKE 'q:st:%' OR shop = 'q:stall' THEN CASE value WHEN 'none' THEN '空いている' WHEN 'some' THEN '混んでいる' ELSE 'かなり混雑' END ELSE CASE value WHEN 'none' THEN CASE shop WHEN 'q:gate' THEN 'すぐ入れる' WHEN 'q:pray' THEN 'すぐ参拝できる' WHEN 'q:amulet' THEN 'すぐ買える' ELSE CASE WHEN shop ~ '受け?取' THEN 'すぐ受け取れる' ELSE '並ばず買える' END END WHEN 'some' THEN '少し並ぶ' WHEN 'long' THEN '長い列' WHEN 'soldout' THEN '売り切れが出ています' WHEN 'ended' THEN '販売は終わっていた' WHEN 'lk_free' THEN '空きあり' WHEN 'lk_few' THEN '残りわずか' WHEN 'lk_full' THEN '空きなし' ELSE '販売していない' END END,
  CASE value WHEN 'none' THEN 0 WHEN 'some' THEN 1 WHEN 'long' THEN 3 WHEN 'lk_free' THEN 0 WHEN 'lk_few' THEN 1 WHEN 'lk_full' THEN 3 ELSE 4 END, created_at, client_id, '' FROM goods_reports WHERE event_id = $1 AND hidden = 0 AND shop NOT IN ('q:end', 'q:open', 'q:start') AND (item = '' OR value = 'soldout') AND created_at >= $2`;
type Rep = { spot_id: number; spot_name: string; value: string; label: string; level: number; created_at: number; client_id: string; sex: string };
/** 地点ごとにまとめる（トイレは女性用と男性用を分ける＝lib/toiletSex.ts） */
function groupReps(reps: Rep[], e: Ev) {
  const m = new Map<string, Rep[]>();
  for (const r of reps) { const k = `${r.spot_id}${r.sex}`; (m.get(k) ?? m.set(k, []).get(k)!).push({ ...r, spot_name: isLockerShop(r.spot_name) ? `コインロッカー ${lockerName(floorOf(e)?.key, r.spot_name)}`.trim() : withSex(r.spot_name, r.sex) }); }
  return m;
}

/** 現地の投稿：直近（FRESH_MIN 分）の投稿を地点ごとに最新1件ずつ。時刻・件数を必ず書く */
function liveText(e: Ev, reps: Rep[]) {
  // 地点ごとに多数決（同じ人は1票）。意見が割れている地点は X には出さない（誤った情報を広めないため）
  const bySpot = groupReps(reps, e);
  const items: Rep[] = [];
  for (const list of bySpot.values()) {
    const c = consensus(list.map((r) => ({ ...r, created_at: Number(r.created_at), who: r.client_id })), Date.now());
    if (c && !c.stale && !c.split) items.push(c.report);
  }
  items.sort((a, b) => b.created_at - a.created_at);
  if (!items.length) return null;
  const newest = items[0].created_at;
  const lines = [
    `【${e.name}｜現地の投稿 ${clockTime(newest)}時点】`,
    `参加者どうしの知らせ合い・${reps.length}件（公式発表ではありません）`,
    ...items.map((r) => `・${r.spot_name}：${r.label}（${clockTime(r.created_at)}）`),
  ];
  // 長すぎるときは composePost が後ろ（古い投稿）の行から削る
  const text = post(lines, link(e, 'x_auto_live'), tags(e, 'live'));
  const content = items.map((r) => `${r.spot_id}${r.sex}:${r.label}`).join('|');
  return { text, content, newest, count: reps.length };
}

/**
 * 1日に作る下書きは平日2件・土日祝5件まで（運営者の判断・2026-12：選ぶのはイベナウ側）。中止・延期と大型イベント（交通規制・特別・名簿で「大」）は数えない（上限なく作る・2026-12）。
 * 選び方（点数の高い順）：現地の投稿（いちばんの価値）＞ 大型イベント（交通規制・特別・名簿で「大」）＞ 大都市圏 ＞ 臨時駐車場・仮設トイレなど公式の案内がある ＞ 最近よく見られている。
 * 時間帯：当日案内は朝（6〜12時・最大2件。夕方の前日案内に1件残す）、前日案内は15〜21時、現地の投稿は8〜23時。
 * 何日も続くイベント（14日以内）は「開催中」として当日案内の候補にする（同じイベントは7日に1回まで）。
 */
export const DAILY_DRAFTS = 3; // 互換のため残す（実際の件数は draftsFor）
/** 1日に作る下書きの数（運営者の判断・2026-12）：平日2件・土日祝と年末年始は5件（イベントに行く人が多い日に厚く） */
export const draftsFor = (day: string) => (isDayOff(day) ? 5 : 2);
/**
 * 案内（前日・当日）を1日に作る数の全体の上限。大型イベントも数える（2026-12-24）：
 * X の無料アカウントは1日50件まで（2026年5月〜・30分ごとの小分けの制限もある）なので、現地の投稿などの分に10件残す
 */
export const DAY_CAP = 40;
/** 大晦日と元日はたくさん投稿する日（運営者の依頼 2026-12-24）：大晦日は今日のものを全部、元日は明日からのものも朝から */
export const isPushDay = (day: string) => ['12-31', '01-01'].includes(day.slice(5));
const METRO_PREFS = ['東京都', '神奈川県', '埼玉県', '千葉県', '大阪府', '京都府', '兵庫県', '愛知県', '福岡県'];
const hourJST = () => new Date(Date.now() + 9 * 3600_000).getUTCHours();

type Scored = { e: Ev; score: number; strong: boolean };
async function scoreEvents(list: Ev[]): Promise<Scored[]> {
  if (!list.length) return [];
  const ids = list.map((e) => e.id);
  const inList = (offset: number) => ids.map((_, i) => `$${i + offset}`).join(', ');
  const views = new Map((await q<{ event_id: number; v: number }>(`SELECT event_id, SUM(views)::int AS v FROM event_views
    WHERE day >= $1 AND event_id IN (${inList(2)}) GROUP BY event_id`, [addDays(todayJST(), -7), ...ids])).map((r) => [r.event_id, r.v]));
  const temp = new Map((await q<{ event_id: number; n: number }>(`SELECT event_id, COUNT(*)::int AS n FROM spots
    WHERE source = 'official_temp' AND event_id IN (${inList(1)}) GROUP BY event_id`, ids)).map((r) => [r.event_id, r.n]));
  // 大型イベント（警察の交通規制・管理画面の「特別」・まとめサイトの名簿で「大」）を最優先（運営者の判断・2026-11）
  const big = new Set((await q<{ id: number }>(`SELECT e.id FROM events e WHERE e.id IN (${inList(1)}) AND ${BIG_EVENT_SQL}`, ids)).map((r) => r.id));
  // 年末年始は厚く・車で行く人が多いもの（駐車場・シャトルの情報）と期間限定（短いもの）を優先（2026-12）。期間の長いイルミネーションなどは後ろへ
  const [ye1, ye2] = yearEndWindow(todayJST());
  return list.map((e) => {
    const days = spanDays(e.start_date, e.end_date);
    const yearEnd = e.start_date <= ye2 && e.end_date >= ye1;
    const car = !!(e.parking_info?.trim() || e.shuttle_info?.trim() || (temp.get(e.id) ?? 0) > 0);
    return {
      e,
      strong: big.has(e.id) || !!e.police, // 「強い」イベント＝大型（交通規制・特別・名簿で「大」）
      score: (big.has(e.id) ? 200 : 0) + (e.police ? 50 : 0) + (METRO_PREFS.includes(e.prefecture) ? 30 : 0) + Math.min(30, (temp.get(e.id) ?? 0) * 10) + topics(e).length * 5 + Math.min(40, views.get(e.id) ?? 0)
        + (yearEnd ? 120 : 0) + (car ? 40 : 0) + (days <= 7 ? 40 : days <= 14 ? 15 : 0) - (days > 30 ? 50 : 0),
    };
  }).sort((a, b) => b.score - a.score);
}

export async function buildDrafts(opts: { liveMinUsers: number; liveGapMin: number }): Promise<Draft[]> {
  const today = todayJST(), tomorrow = addDays(today, 1), h = hourJST();
  const out: Draft[] = [];
  // 今日すでに作った分（取り消したものも数える＝作り直さない）
  const dayStart = Date.parse(`${today}T00:00:00+09:00`);
  // 大型イベント（交通規制・特別・名簿で「大」）の下書きは数えない＝上限なく作る（運営者の判断・2026-12：大型イベントが重なる日は全部知らせる）
  const made = await q<{ kind: string }>(`SELECT p.kind FROM sns_posts p JOIN events e ON e.id = p.event_id WHERE p.created_at >= $1 AND p.kind IN ('pre', 'today', 'live')
    AND p.snapshot <> '${FEST_MARK}' AND p.dedupe_key NOT LIKE 'manual:%' AND NOT (${BIG_EVENT_SQL} OR e.police = 1)`, [dayStart]); // フェスの呼びかけも数えない
  const push = isPushDay(today);
  const limit = draftsFor(today);
  let left = push ? 8 : limit - made.length; // 大晦日・元日は、案内とは別に現地の投稿を1回8件まで
  let capLeft = DAY_CAP - ((await q<{ n: number }>("SELECT COUNT(*)::int AS n FROM sns_posts WHERE created_at >= $1 AND kind IN ('pre', 'today')", [dayStart]))[0]?.n ?? 0);
  const madeToday = made.filter((m) => m.kind === 'today').length;
  // 平日も当日・前日の案内を作る（運営者の依頼 2026-12：X の運用を毎日続けるため。前は平日は大型イベントだけだった）。
  // 数は平日2件まで（大型は数えない）のまま、点数の高い順に選ぶ

  // 中止・延期（数に入れない。終了していないもの。必ず管理者が確認してから投稿）
  for (const e of await q<Ev>(`${EV_SELECT} AND e.status IN ('canceled', 'postponed') AND e.end_date >= $1`, [today])) {
    out.push({ event_id: e.id, kind: 'status', text: statusText(e), dedupe_key: `status:${e.id}:${e.status}:${e.start_date}`, snapshot: '' });
  }

  // 現地の投稿（開催中・直近の投稿が複数人から・前回から一定時間あいている）＝いちばん優先
  if (h >= 8 && h < 23) {
    const since = Date.now() - FRESH_MIN * 60_000;
    const ongoing = await q<Ev>(`${EV_SELECT} AND e.status = 'scheduled' AND ${notStopped('$1')} AND e.start_date <= $1 AND e.end_date >= $1`, [today]);
    const strongIds = new Set((await scoreEvents(ongoing)).filter((x) => x.strong).map((x) => x.e.id));
    for (const e of ongoing) {
      const strong = strongIds.has(e.id);
      if (left <= 0 && !strong) continue;
      const reps = await q<Rep>(`SELECT r.spot_id, s.name AS spot_name, r.value, r.label, r.level, r.created_at, r.client_id, r.sex FROM reports r JOIN spots s ON s.id = r.spot_id
        WHERE s.source <> 'venue_off' AND r.event_id = $1 AND r.hidden = 0 AND r.created_at >= $2 ${GOODS_REPS} ORDER BY created_at DESC`, [e.id, since]);
      if (new Set(reps.map((r) => r.client_id)).size < opts.liveMinUsers) continue; // 1人だけの投稿では発信しない
      const last = (await q<{ created_at: number; snapshot: string }>(`SELECT created_at, snapshot FROM sns_posts WHERE event_id = $1 AND kind = 'live'
        AND status IN ('draft', 'posted') ORDER BY created_at DESC LIMIT 1`, [e.id]))[0];
      if (last && Date.now() - last.created_at < opts.liveGapMin * 60_000) continue;
      const l = liveText(e, reps);
      if (!l) continue;
      if (last && (JSON.parse(last.snapshot || '{}') as { content?: string }).content === l.content) continue; // 前回と同じ状況なら出さない
      const hash = crypto.createHash('sha1').update(l.content).digest('hex').slice(0, 12);
      out.push({ event_id: e.id, kind: 'live', text: l.text, dedupe_key: `live:${e.id}:${today}:${hash}`,
        snapshot: JSON.stringify({ content: l.content, newest: l.newest, count: l.count }) });
      if (!strong) left--;
    }
  }

  // ライブ・試合：入場の1時間前（定期実行が15分ごとなので、75分前から作る。ほかの案内の数には入れない）
  let gn = 0;
  for (const { e, at, open } of await gatePlan(today)) {
    const left = at - Date.now();
    if (left <= 75 * 60_000 && left > 0) out.push({ event_id: e.id, kind: 'gate', text: gateText(e, today, open, gn), dedupe_key: `gate:${e.id}:${today}`, snapshot: '' });
    gn++;
  }

  // ライブ・試合：終わるころ（ページが「帰り」に切り替わる10分前から1時間のあいだに1回）
  let hn = 0;
  for (const { e, at, day } of await homePlan(today)) {
    const gone = Date.now() - at;
    if (gone >= -10 * 60_000 && gone < 60 * 60_000) out.push({ event_id: e.id, kind: 'home', text: homeText(e, day, hn), dedupe_key: `home:${e.id}:${at}`, snapshot: '' });
    hn++;
  }
  // 終わった時間を教えてもらうお願い（ライブは全部・試合は大きいものだけ）
  for (const { e, at, to, day } of await homePlan(today, true)) {
    const gone = Date.now() - at;
    if (gone < 0 || Date.now() >= to) continue;
    const x = await endInfo(e, day, at);
    if (x && (x.got || gone >= (x.official ? 30 : 45) * 60_000)) out.push({ event_id: e.id, kind: 'end', text: endText(e, x.got), dedupe_key: `end:${e.id}:${at}`, snapshot: JSON.stringify({ day, at }) });
  }

  // フェス・大きな展示場の催し：開催中は毎朝1回、投稿の呼びかけ（7日に1回の決まりは使わない）
  if (h >= 6 && h < 12 && today.slice(5) !== '12-31') { // 大晦日は下でまとめて作る
    const had = new Set((await q<{ event_id: number }>("SELECT event_id FROM sns_posts WHERE kind IN ('today', 'new') AND created_at >= $1", [dayStart])).map((r) => r.event_id));
    const all = (await q<Ev>(`${EV_SELECT} AND e.status = 'scheduled' AND ${notStopped('$1')} AND e.start_date <= $1 AND e.end_date >= $1`, [today])).filter((e) => isFest(e, today));
    let n = 0;
    let room = FEST_DAILY - all.filter((e) => had.has(e.id)).length;
    for (const { e } of await scoreEvents(all.filter((x) => !had.has(x.id)))) {
      if (room-- <= 0 || capLeft <= 0) break;
      out.push({ event_id: e.id, kind: 'today', text: festText(e, today, n++), dedupe_key: `today:${e.id}:${today}`, snapshot: FEST_MARK });
      capLeft--;
    }
  }
  // 明日のライブ・試合（昼の11時から＝前の日の昼に出した T.M.Revolution がよく見られた・運営者 2027-01-01・v31.7）：ほかの案内の数に入れず、大晦日・元日も必ず作る（運営者の依頼 2026-12-31）。続きの公演は、3日以内のものか、今日が休みで明日からまた始まるときだけ
  const off = await floorsOff(q).catch(() => new Set<string>());
  if (h >= 11 && h < 22) {
    const all = (await q<Ev>(`${EV_SELECT} AND e.status = 'scheduled' AND ${notStopped('$1')} AND e.start_date <= $1 AND e.end_date >= $1`, [tomorrow]))
      .filter((e) => queueFor(e) === 'gate' && isHallGenre({ ...e, venue_name: e.venue_name ?? '' }) && !closedOn(e.time_text, tomorrow) && !noShow(e, tomorrow)
        && (e.start_date === tomorrow || spanDays(e.start_date, e.end_date) <= 3 || closedOn(e.time_text, today) || noShow(e, today)));
    let n = 0;
    for (const { e } of (await scoreEvents(all)).slice(0, PRE_LIVE_DAILY))
      out.push({ event_id: e.id, kind: 'pre', text: preText(e, today, n++, off), dedupe_key: `pre:${e.id}:${e.start_date === tomorrow ? e.start_date : tomorrow}`, snapshot: FEST_MARK });
  }
  const preKeys = out.filter((d) => d.kind === 'pre').map((d) => d.dedupe_key);
  // 今日のライブ：当日案内を必ず（前日・当日・終了後のセット・ほかの案内の数に入れない・v32.3）
  if (h >= 6 && h < 21) {
    const all = (await q<Ev>(`${EV_SELECT} AND e.status = 'scheduled' AND ${notStopped('$1')} AND e.start_date <= $1 AND e.end_date >= $1`, [today]))
      .filter((e) => isLiveX(e) && !closedOn(e.time_text, today) && !noShow(e, today) && !overForX(e, today) && !out.some((d) => d.kind === 'today' && d.event_id === e.id));
    for (const { e } of await scoreEvents(all)) {
      const text = dayText(e, today, out.length, off);
      if (text) out.push({ event_id: e.id, kind: 'today', text, dedupe_key: `today:${e.id}:${today}`, snapshot: FEST_MARK });
    }
  }
  const done = new Set(out.filter((d) => d.kind === 'today').map((d) => d.event_id)); // 上で作ったものは、ふつうの当日案内を重ねない

  // 大晦日：今日開催のもの（期間14日以内）を全部、朝から一度に出す（運営者の依頼 2026-12-31。40件の上限・7日に1回の決まりは使わない）
  if (today.slice(5) === '12-31') {
    if (h < 6 || h >= 21) return out;
    const had = new Set((await q<{ event_id: number }>("SELECT event_id FROM sns_posts WHERE kind IN ('today', 'new') AND created_at >= $1", [dayStart])).map((r) => r.event_id));
    const all = (await q<Ev>(`${EV_SELECT} AND e.status = 'scheduled' AND ${notStopped('$1')} AND e.start_date <= $1 AND e.end_date >= $1
      AND e.end_date::date - e.start_date::date <= 14`, [today])).filter((e) => !closedOn(e.time_text, today));
    // 同じ会場・同じ出演者のページが2つあるときは1つだけ（時刻の分かるほう・もう出したほう）
    const dup = (e: Ev) => all.some((x) => x.id !== e.id && !!e.venue_name && x.venue_name === e.venue_name && sameAct(x.name, e.name)
      && (had.has(x.id) !== had.has(e.id) ? had.has(x.id) : !!x.time_text !== !!e.time_text ? !!x.time_text : x.id < e.id));
    let n = 0;
    for (const { e } of await scoreEvents(all.filter((x) => !had.has(x.id) && !done.has(x.id) && !dup(x)))) {
      const fest = isFest(e, today);
      out.push({ event_id: e.id, kind: 'today', text: queueFor({ ...e, venue_name: e.venue_name ?? '' }) === 'gate' ? gateText(e, today, '', n) : fest ? festText(e, today, n) : guideText(e, 'today', today, n), dedupe_key: `today:${e.id}:${today}`, snapshot: fest ? FEST_MARK : '' });
      n++;
    }
    return out;
  }

  if (push) { await fillPool(out, today, h, dayStart, off); return out; } // 元日

  // 当日案内（朝）：今日から始まるもの＋何日も続く開催中のもの（14日以内・同じイベントは7日に1回）。夕方の前日案内に1件残す
  if (h >= 6 && h < 12) {
    // 平日は朝に最大1件（夕方の前日案内に1件残す）、土日祝は朝に最大3件。大型イベントは数えずに全部
    let room = Math.min(left - 1, (limit >= 5 ? 3 : 1) - madeToday);
    {
      const recent = new Set((await q<{ event_id: number }>(`SELECT event_id FROM sns_posts WHERE kind = 'today' AND created_at >= $1`, [Date.now() - 7 * 86400_000])).map((r) => r.event_id));
      const cands = (await q<Ev>(`${EV_SELECT} AND e.status = 'scheduled' AND ${notStopped('$1')} AND e.start_date <= $1 AND e.end_date >= $1
        AND e.end_date::date - e.start_date::date <= 14`, [today])).filter((e) => !recent.has(e.id) && !done.has(e.id) && !closedOn(e.time_text, today));
      for (const { e, strong } of (await scoreEvents(cands))) {
        if (capLeft <= 5) break; // 夕方の前日案内に5件残す
        if (!strong && room <= 0) continue;
        out.push({ event_id: e.id, kind: 'today', text: guideText(e, 'today', today, out.length), dedupe_key: `today:${e.id}:${today}`, snapshot: '' });
        capLeft--;
        if (!strong) { left--; room--; }
      }
    }
  }

  // 前日案内（夕方）：明日から始まるもの
  if (h >= 15 && h < 21) {
    const cands = await q<Ev>(`${EV_SELECT} AND e.status = 'scheduled' AND ${notStopped('$1')} AND e.start_date = $1`, [tomorrow]);
    const had = new Set((await q<{ dedupe_key: string }>("SELECT dedupe_key FROM sns_posts WHERE created_at >= $1 AND kind = 'pre'", [dayStart])).map((r) => r.dedupe_key).concat(preKeys));
    for (const { e, strong } of (await scoreEvents(cands))) {
      if (capLeft <= 0) break;
      if (had.has(`pre:${e.id}:${e.start_date}`)) continue; // もう作ってあるもの
      if (!strong && left <= 0) continue;
      out.push({ event_id: e.id, kind: 'pre', text: preText(e, today, out.length, off), dedupe_key: `pre:${e.id}:${e.start_date}`, snapshot: '' });
      capLeft--;
      if (!strong) left--;
    }
  }
  await fillPool(out, today, h, dayStart, off);
  return out;
}

/** ドームなどで開くが、公演でも試合でもないもの（トミカ博など） */
const EXPO_LIKE = /博 in |博（|博覧会|マルシェ|ドッグパーク/;
/** その日の文（ライブ・試合／フェス／ふつうの行事）。終わった・休みの日は null */
const dayText = (e: Ev, today: string, n: number, off: Set<string>) => againText(e, today, Date.now(), off)?.(n) ?? null;
const HATSU = /初詣|初もうで/;
/** 初詣など参拝の行事：X は「余ったら出す」＝いつも最後・「まず出す」には入れない（運営者の判断 2027-01-01・v32.4：ライブ・コンサートを優先） */
const isSpare = (e: Ev) => HATSU.test(e.name) || queueFor({ ...e, venue_name: e.venue_name ?? '' }) === 'pray';
const spareLast = <T extends { e: Ev }>(l: T[]) => [...l.filter((x) => !isSpare(x.e)), ...l.filter((x) => isSpare(x.e))];
/** 年越しの行事は、元日の朝にはもう終わっている（初詣・今日も時刻の書かれた公演は残す） */
const overForX = (e: Ev, today: string) => isOver({ ...e, venue_name: e.venue_name ?? '' })
  || (today.slice(5) === '01-01' && e.start_date < today && e.end_date <= addDays(today, 1) && /カウントダウン|COUNTDOWN|年越/i.test(e.name) && !HATSU.test(e.name) && !showTimes(e.time_text ?? '', today).start.some((m) => m >= 360));

/**
 * 運営者が自分で選ぶための下書きを、1日60件まで足す（運営者の依頼 2027-01-01・v28.8：まず出す20件＋自分で選ぶ30件）。点数の高い順。
 * 今日のもの（期間14日以内）と、明日からのもの（元日は朝から・ほかの日は15時から）。7日に1回の決まりは、ライブ・試合と三が日の初詣には使わない
 */
export const POOL = 60;
async function fillPool(out: Draft[], today: string, h: number, dayStart: number, off: Set<string>) {
  if (h < 6 || h >= 21) return;
  const tomorrow = addDays(today, 1), sanga = today.slice(5) <= '01-03';
  const made = await q<{ event_id: number; kind: string; dedupe_key: string }>("SELECT event_id, kind, dedupe_key FROM sns_posts WHERE created_at >= $1 AND kind IN ('pre', 'today', 'new')", [dayStart]);
  const mine = [...made, ...out.filter((d) => d.kind === 'pre' || d.kind === 'today')];
  let room = (h < 11 ? 30 : h < 15 ? 45 : POOL) - mine.length;
  if (room <= 0) return;
  const had = new Set(mine.map((d) => d.event_id));
  const recent = new Set((await q<{ event_id: number }>("SELECT event_id FROM sns_posts WHERE kind = 'today' AND created_at >= $1", [Date.now() - 7 * 86400_000])).map((r) => r.event_id));
  const now = (await q<Ev>(`${EV_SELECT} AND e.status = 'scheduled' AND ${notStopped('$1')} AND e.start_date <= $1 AND e.end_date >= $1
    AND e.end_date::date - e.start_date::date <= 14`, [today])).filter((e) => !had.has(e.id) && !overForX(e, today)
      && (!recent.has(e.id) || (sanga && HATSU.test(e.name)) || hallPage({ ...e, venue_name: e.venue_name ?? '' })));
  const next = isPushDay(today) || h >= 15 ? (await q<Ev>(`${EV_SELECT} AND e.status = 'scheduled' AND ${notStopped('$1')} AND e.start_date = $1`, [tomorrow])).filter((e) => !had.has(e.id)) : [];
  const nowIds = new Set(now.map((e) => e.id));
  for (const { e } of spareLast(await scoreEvents([...now, ...next]))) {
    if (room <= 0) break;
    const isNow = nowIds.has(e.id), text = isNow ? dayText(e, today, out.length, off) : preText(e, today, out.length, off);
    if (!text) continue;
    out.push({ event_id: e.id, kind: isNow ? 'today' : 'pre', text, dedupe_key: isNow ? `today:${e.id}:${today}` : `pre:${e.id}:${e.start_date}`, snapshot: '' });
    room--;
  }
}

/** 下書きに控えた公演（日・時間帯のはじめ）から、いまの投稿に合わせた「終わった時間」の文 */
async function endDraft(e: Ev, snapshot: string): Promise<string | null> {
  let s: { day?: string; at?: number } = {}; try { s = JSON.parse(snapshot || '{}'); } catch { /* 古い形 */ }
  const x = s.day && s.at ? await endInfo(e, s.day, s.at) : null;
  return x ? endText(e, x.got) : null;
}

/**
 * スマホの管理ページの「🎤 ライブの3回セット」：今日と明日のライブごとに、前日・当日・終了後を X に出したか。
 * posted＝出した・draft＝下書きあり・none＝出していない（出す時間がすぎた）・later＝これから（at＝目安の時刻）・unknown＝開演時刻が未確認なので終了後は出ない
 */
export type SetState = { s: 'posted' | 'draft' | 'none' | 'later' | 'unknown'; at?: number };
export async function liveSets(nowMs = Date.now()): Promise<{ id: number; name: string; tomorrow: boolean; pre: SetState; day: SetState; end: SetState }[]> {
  const today = todayJST(nowMs), tomorrow = addDays(today, 1), t0 = Date.parse(`${today}T00:00:00+09:00`), D = 86400_000, res = [];
  for (const d of [today, tomorrow]) {
    const evs = (await q<Ev>(`${EV_SELECT} AND e.status = 'scheduled' AND ${notStopped('$1')} AND e.start_date <= $1 AND e.end_date >= $1`, [d])).filter((e) => isLiveX(e) && !closedOn(e.time_text, d) && !noShow(e, d));
    if (!evs.length) continue;
    const t = d === today ? t0 : t0 + D;
    const posts = await q<{ event_id: number; kind: string; status: string; at: number }>(`SELECT event_id, kind, status, GREATEST(COALESCE(posted_at, 0), created_at) AS at FROM sns_posts
      WHERE event_id IN (${evs.map((e) => e.id).join(',')}) AND status IN ('draft', 'posted') AND GREATEST(COALESCE(posted_at, 0), created_at) >= $1`, [t - D]);
    for (const e of evs) {
      const of = (kinds: string[], from: number): SetState['s'] => { const l = posts.filter((p) => p.event_id === e.id && kinds.includes(p.kind) && Number(p.at) >= from); return l.some((p) => p.status === 'posted') ? 'posted' : l.length ? 'draft' : 'none'; };
      const wins = homeWindowsOf({ ...e, venue_name: e.venue_name ?? '' }, d), at = wins.length ? wins[wins.length - 1][0] + 45 * 60_000 : 0;
      const pre = of(['pre', 'new'], t - D), day = d === today ? of(['today', 'gate', 'again'], t) : 'none', end = d === today ? of(['end'], t) : 'none';
      res.push({ id: e.id, name: e.name, tomorrow: d === tomorrow,
        pre: pre === 'none' && d === tomorrow && nowMs < t0 + 11 * 3600_000 ? { s: 'later' as const, at: t0 + 11 * 3600_000 } : { s: pre },
        day: day === 'none' && nowMs < t + 6 * 3600_000 ? { s: 'later' as const, at: t + 6 * 3600_000 } : { s: day },
        end: end !== 'none' ? { s: end } : !at ? { s: 'unknown' as const } : nowMs < at + 15 * 60_000 ? { s: 'later' as const, at } : { s: 'none' as const } });
    }
  }
  return res;
}

/** X の無料アカウントで1日に出せる数と、スマホの管理ページで「まず出す」数（運営者の依頼 2027-01-01） */
export const X_DAY = 50, X_MUST = 20;
/**
 * 下書きを「いま出すべき順」に並べる（現地の投稿は別の枠なので入れない）。点数が大きいほど先。
 * 中止・延期 ＞ 終わるころ・入場1時間前・もうすぐ始まる（時間が決まっている）＞ 今日のライブ・試合 ＞ 駅伝など日にちの決まった行事 ＞ 明日のライブ・試合（昼の11時から上へ）＞ ほか（大型・都市・閲覧の多い順）＞ 初詣など参拝の行事（余ったら出す・v32.4）。
 * 文はいまの段階に合わせて作り直す（開演をすぎたのに「本日○時開演」と出さない）。もう終わったものは外す。
 */
export async function rankDrafts(nowMs = Date.now()): Promise<Map<number, { score: number; timely: boolean; spare: boolean; text: string }>> {
  const today = todayJST(nowMs), h = new Date(nowMs + 9 * 3600_000).getUTCHours(), t0 = Date.parse(`${today}T00:00:00+09:00`), res = new Map<number, { score: number; timely: boolean; spare: boolean; text: string }>();
  const rows = await q<{ id: number; event_id: number; kind: SnsKind; text: string; snapshot: string }>(`SELECT id, event_id, kind, text, snapshot FROM sns_posts WHERE status = 'draft' AND kind <> 'live'
    AND (kind NOT IN ('pre', 'today') OR created_at >= $1) AND (kind NOT IN ('gate', 'home') OR created_at >= $2) AND (kind <> 'end' OR created_at >= $3)`, [t0, nowMs - 90 * 60_000, nowMs - 120 * 60_000]);
  if (!rows.length) return res;
  const ids = [...new Set(rows.map((r) => r.event_id))], evs = new Map((await q<Ev>(`${EV_SELECT} AND e.id IN (${ids.map((_, i) => `$${i + 1}`).join(', ')})`, ids)).map((e) => [e.id, e]));
  const base = new Map((await scoreEvents([...evs.values()])).map((x) => [x.e.id, Math.min(400, x.score)]));
  const seen = new Map((await q<{ event_id: number; v: number }>('SELECT event_id, views::int AS v FROM event_views WHERE day = $1', [today])).map((r) => [r.event_id, r.v])); // きょうよく見られているものを少し上へ
  const posted = new Set((await q<{ event_id: number }>("SELECT event_id FROM sns_posts WHERE status = 'posted' AND posted_at >= $1", [t0])).map((r) => r.event_id));
  const off = await floorsOff(q).catch(() => new Set<string>()), timed = new Set(rows.filter((r) => r.kind === 'gate' || r.kind === 'home' || r.kind === 'end').map((r) => r.event_id));
  const last = new Map<number, number>(); // 「終わるころ」と「終わった時間」が両方残っていれば、新しいほうだけ
  for (const r of rows) if (r.kind === 'home' || r.kind === 'end') last.set(r.event_id, Math.max(last.get(r.event_id) ?? 0, r.id));
  for (const r of rows) {
    const e = evs.get(r.event_id);
    if (!e) continue;
    const hall = hallPage({ ...e, venue_name: e.venue_name ?? '' }) && !EXPO_LIKE.test(e.name), shrine = shrineRank(e.name), fixed = RUSH_FIRST.test(e.name) && !HATSU.test(e.name);
    let score = base.get(e.id) ?? 0, text = r.text, timely = false;
    if (r.kind === 'status') { score = 1000; timely = true; }
    else if (r.kind === 'home' || r.kind === 'end') {
      if (last.get(e.id) !== r.id) continue;
      score = r.kind === 'end' ? 960 : 950; timely = true;
      if (r.kind === 'end') text = await endDraft(e, r.snapshot) ?? text; // 開いたときの投稿に合わせる
    }
    else if (r.kind === 'gate') { score = 920; timely = true; }
    else if (r.kind === 'pre') score = hall ? (h >= 11 ? 720 : 560) : fixed ? (h >= 15 ? 715 : 650) : Math.max(0, score - 40);
    else {
      if (r.kind === 'today') {
        if (overForX(e, today) || timed.has(e.id)) continue; // 入場1時間前・終わるころの下書きがあるときは、そちらだけ
        const t = againText(e, today, nowMs, off); // もう終わったものは出さない
        if (!t) continue;
        if (hall) text = t(r.id);
      }
      if (startsSoon(e, nowMs)) { score = 900; timely = true; }
      else if (hall) score = 700;
      else if (fixed) score = h < 14 ? 690 : 380; // 駅伝などは昼すぎに終わる
      if (posted.has(e.id)) score -= 300;
    }
    const spare = r.kind !== 'status' && isSpare(e); // 参拝の行事は、始まる時刻に関係なく最後（有名な寺社から）
    if (spare) { timely = false; score = (shrine < 99 ? -500 - shrine * 2 : -700 + score / 10) - (posted.has(e.id) ? 300 : 0); }
    res.set(r.id, { spare, score: score + Math.min(9, (base.get(e.id) ?? 0) / 45) + Math.min(30, (seen.get(e.id) ?? 0) / 5), timely, text });
  }
  return res;
}

/** 文の書き方を変えたら上げる：まだ出していない今日の案内の下書きを、新しい文に1回だけ書きかえる */
const WORD_VER = '11';
export async function rewordDrafts(): Promise<number> {
  const { getSetting, setSetting } = await import('../collect/run');
  if ((await getSetting('x_word_ver', '')) === WORD_VER) return 0;
  const today = todayJST();
  const rows = await q<{ id: number; event_id: number; kind: string }>("SELECT id, event_id, kind FROM sns_posts WHERE status = 'draft' AND kind IN ('pre', 'today', 'gate', 'home') AND created_at >= $1 ORDER BY id", [Date.parse(`${today}T00:00:00+09:00`)]);
  const off = await floorsOff(q).catch(() => new Set<string>()), nowMs = Date.now();
  let n = 0;
  for (const r of rows) {
    const e = (await q<Ev>(`${EV_SELECT} AND e.id = $1`, [r.event_id]))[0];
    if (!e) continue;
    const text = r.kind === 'pre' ? preText(e, today, n, off)
      : r.kind === 'home' ? homeText(e, today, n)
      : r.kind === 'today' && againText(e, today, nowMs, off)?.(n) || ( // いまの段階（公演中・帰り）に合う文に
        r.kind === 'gate' || queueFor(e) === 'gate' ? gateText(e, today, r.kind === 'gate' ? gateTime(e, today)?.open ?? '' : '', n)
        : isFest(e, today) ? festText(e, today, n) : guideText(e, 'today', today, n));
    await q("UPDATE sns_posts SET text = $1, updated_at = $2 WHERE id = $3 AND status = 'draft'", [text, Date.now(), r.id]);
    n++;
  }
  await setSetting('x_word_ver', WORD_VER);
  return n;
}

/** 下書きを保存する。すでに同じキーがあれば何もしない。作った件数を返す */
export async function saveDrafts(drafts: Draft[]) {
  let n = 0;
  const now = Date.now();
  for (const d of drafts) {
    const r = await q(`INSERT INTO sns_posts (event_id, channel, kind, text, dedupe_key, status, snapshot, created_at, updated_at)
      VALUES ($1, 'x', $2, $3, $4, 'draft', $5, $6, $6) ON CONFLICT (dedupe_key) DO NOTHING RETURNING id`,
      [d.event_id, d.kind, d.text, d.dedupe_key, d.snapshot, now]);
    n += r.length;
  }
  return n;
}

/**
 * スマホの管理ページから「投稿を X にもっていく」ための文面（運営者の依頼 2026-12）。自動の下書き（2人以上・30分以内）を待たずに、運営者が見て出す用。
 * 直近 hours 時間の投稿を地点ごとに最新1件ずつ（意見が割れている地点は出さない）。
 */
export async function manualLiveText(eventId: number, hours = 2): Promise<{ text: string; count: number; newest: number; content: string; times: number[] } | null> {
  const e = (await q<Ev>(`${EV_SELECT} AND e.id = $1`, [eventId]))[0];
  if (!e) return null;
  const reps = await q<Rep>(`SELECT r.spot_id, s.name AS spot_name, r.value, r.label, r.level, r.created_at, r.client_id, r.sex FROM reports r JOIN spots s ON s.id = r.spot_id
    WHERE s.source <> 'venue_off' AND r.event_id = $1 AND r.hidden = 0 AND r.ip_hash <> 'seed' AND r.created_at >= $2 ${GOODS_REPS} ORDER BY created_at DESC`, [eventId, Date.now() - hours * 3600_000]);
  if (!reps.length) return null;
  const bySpot = groupReps(reps, e);
  const items: Rep[] = [];
  for (const list of bySpot.values()) {
    const latest = list[0];
    // 直近30分に違う答えが混ざっていれば出さない（誤った情報を広めないため）
    const recent = list.filter((r) => Number(r.created_at) >= Number(latest.created_at) - FRESH_MIN * 60_000);
    if (new Set(recent.map((r) => r.label)).size > 1) continue;
    items.push(latest);
  }
  if (!items.length) return null;
  items.sort((a, b) => Number(b.created_at) - Number(a.created_at));
  const lines = [
    `【${e.name}｜現地の投稿 ${clockTime(Number(items[0].created_at))}時点】`,
    `参加者どうしの知らせ合い・${reps.length}件（公式発表ではありません）`,
    ...items.map((r) => `・${r.spot_name}：${r.label}（${clockTime(Number(r.created_at))}）`),
  ];
  return { text: post(lines, link(e, 'x_manual_live'), tags(e, 'live')), count: reps.length, newest: Number(reps[0].created_at), content: items.map((r) => `${r.spot_id}${r.sex}:${r.label}`).join('|'), times: reps.map((r) => Number(r.created_at)) };
}

/** 「今日の投稿」から X に出したあと、新しい投稿が何件たまったらもう一度「X で投稿する」を出すか（運営者の依頼 2026-12-31） */
export const X_AGAIN = 2;
/** そのイベントの現地の投稿を、今日さいごに X に出したとき（at）と、そのとき載せたいちばん新しい投稿の時刻（seen）。出していなければ null */
export async function lastLiveOnX(eventId: number, since: number): Promise<{ at: number; seen: number } | null> {
  const r = (await q<{ posted_at: number; snapshot: string }>("SELECT posted_at, snapshot FROM sns_posts WHERE event_id = $1 AND kind = 'live' AND status = 'posted' AND posted_at >= $2 ORDER BY posted_at DESC LIMIT 1", [eventId, since]))[0];
  if (!r) return null;
  let seen = 0; try { seen = Number((JSON.parse(r.snapshot || '{}') as { newest?: number }).newest) || 0; } catch { /* 古い形 */ }
  return { at: Number(r.posted_at), seen: seen || Number(r.posted_at) };
}
/** 「今日の投稿」の「X で投稿する」を押した記録。同じイベントの「いま現地の投稿があります」の下書きも、二重に出さないように取り消す */
export async function markLiveOnX(eventId: number, seen: number) {
  const x = await manualLiveText(eventId), now = Date.now();
  if (!x) return;
  const newest = seen > 0 && seen <= now ? seen : x.newest;
  await q(`INSERT INTO sns_posts (event_id, channel, kind, text, dedupe_key, status, snapshot, posted_at, created_at, updated_at) VALUES ($1, 'x', 'live', $2, $3, 'posted', $4, $5, $5, $5) ON CONFLICT (dedupe_key) DO NOTHING`,
    [eventId, x.text, `manual:${eventId}:${newest}`, JSON.stringify({ content: x.content, newest, count: x.count }), now]);
  await q("UPDATE sns_posts SET status = 'canceled', updated_at = $2 WHERE event_id = $1 AND kind = 'live' AND status = 'draft'", [eventId, now]);
}

/**
 * よく見られているイベントを、X にもう一度出す（運営者の依頼 2026-12-31・スマホの管理ページ「本日の投稿（X）」）。下書きは作らず、開いたときに選ぶ＝0円・自動では投稿しない。
 * 選ぶもの：きょうの閲覧が AGAIN_VIEWS 回以上・きょう開催中か明日始まるもの・前に X に出したことがある（7日以内）・さいごに出してから2時間以上・きょう出したのが4回まで・まだ出していない下書きが無いもの。
 * 文はいまの段階（入場前・公演中・帰り）に合わせ、きょう出した文と同じものは使わない（X は同じ文の連投を断るため）
 */
export const AGAIN_VIEWS = 10, AGAIN_GAP_H = 2, AGAIN_DAY = 4, AGAIN_MAX = 8;
export type Again = { id: number; name: string; text: string; views: number; last: number };
export async function hotAgain(nowMs = Date.now()): Promise<Again[]> {
  const today = todayJST(nowMs), tomorrow = addDays(today, 1), t0 = Date.parse(`${today}T00:00:00+09:00`);
  const hot = await q<{ id: number; views: number; last: number; n: number }>(`SELECT e.id, v.views::int AS views, MAX(p.posted_at) AS last, COUNT(*) FILTER (WHERE p.posted_at >= $4)::int AS n
    FROM events e JOIN event_views v ON v.event_id = e.id AND v.day = $1 AND v.views >= $3 JOIN sns_posts p ON p.event_id = e.id AND p.status = 'posted' AND p.posted_at >= $5
    WHERE e.published = 1 AND e.is_sample = 0 AND e.status = 'scheduled' AND e.end_date >= $1 AND e.start_date <= $2
      AND ${notStopped("CASE WHEN e.start_date > $1 THEN $2 ELSE $1 END")} AND NOT EXISTS (SELECT 1 FROM sns_posts d WHERE d.event_id = e.id AND d.status = 'draft')
    GROUP BY e.id, v.views HAVING MAX(p.posted_at) <= $6 AND COUNT(*) FILTER (WHERE p.posted_at >= $4) < ${AGAIN_DAY} ORDER BY v.views DESC, e.id LIMIT 30`,
  [today, tomorrow, AGAIN_VIEWS, t0, nowMs - 7 * 86400_000, nowMs - AGAIN_GAP_H * 3600_000]);
  if (!hot.length) return [];
  const off = await floorsOff(q).catch(() => new Set<string>()), out: Again[] = [];
  const evs = new Map((await q<Ev>(`${EV_SELECT} AND e.id IN (${hot.map((h) => h.id).join(',')})`)).map((e) => [e.id, e]));
  for (const { h, e } of spareLast(hot.flatMap((h) => { const e = evs.get(h.id); return e ? [{ h, e }] : []; }))) {
    if (out.length >= AGAIN_MAX) break;
    const make = againText(e, today, nowMs, off);
    if (!make) continue;
    const used = new Set((await q<{ text: string }>("SELECT text FROM sns_posts WHERE event_id = $1 AND status = 'posted' AND posted_at >= $2", [h.id, t0])).map((r) => r.text));
    const text = Array.from({ length: 6 }, (_, i) => make(h.n + out.length + i)).find((t) => !used.has(t));
    if (text) out.push({ id: h.id, name: e.name, text, views: h.views, last: Number(h.last) });
  }
  return out;
}
/** いまの段階に合う文を作る関数（終わった・休みの日は null） */
function againText(e: Ev, today: string, nowMs: number, off: Set<string>): ((n: number) => string) | null {
  const v = { ...e, venue_name: e.venue_name ?? '' };
  if (e.start_date > today) return (n) => preText(e, today, n, off);
  if (closedOn(e.time_text, today)) return null;
  const home = homeWindowsOf(v, today), end = showTimes(e.time_text ?? '', today).end;
  if (hallPage(v) && queueFor(e) === 'gate') {
    const info = { on: true, gate: gateWindows(v, today), home, over: Math.max(0, ...home.map(([, b]) => b)) }, p = phaseAt(nowMs, info);
    if (p === 'home') return homeNow(nowMs, info) ? (n) => homeText(e, today, n) : null;
    const g = gateTime(e, today); // 開場をすぎたら「○時開場」とは書かない
    if (p !== 'show') return (n) => gateText(e, today, g && g.at > nowMs ? g.open : '', n);
    const f = floorOf(v), see = ([f && !off.has(f.key) && 'トイレ列', hasGoods(v) && 'グッズ列'].filter(Boolean).join('や') || '会場') + 'の混雑状況';
    return (n) => together(e, turn(today, n, 6), { when: `ただいま${EXPO_LIKE.test(e.name) ? '開催中' : e.genre_slug === 'sports' ? '試合中' : '公演中'}！`, to: 'いま会場にいる方へ。', see, tell: '並んだら', tags: goodsTags(v) });
  }
  if (end.length && nowMs > Date.parse(`${today}T00:00:00+09:00`) + Math.max(...end) * 60_000) return null;
  return isFest(e, today) ? (n) => festText(e, today, n) : (n) => guideText(e, 'today', today, n);
}
/** 「もう一度 X で投稿」を押した記録（1日の下書きの数には入らない） */
export async function markAgainOnX(eventId: number, text: string) {
  const now = Date.now();
  await q(`INSERT INTO sns_posts (event_id, channel, kind, text, dedupe_key, status, snapshot, posted_at, created_at, updated_at) VALUES ($1, 'x', 'again', $2, $3, 'posted', '', $4, $4, $4) ON CONFLICT (dedupe_key) DO NOTHING`,
    [eventId, text, `again:${eventId}:${Math.floor(now / 600_000)}`, now]);
}
