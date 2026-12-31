import 'server-only';
import { bigrams, looseMatch, strictWords } from './searchWords';
import { cache } from 'react';
import { consensus } from './consensus';
import { one, q, type Param } from './db';
import { addDays, todayJST, weekendRange } from './dates';
import { FEED_HOURS, FRESH_MIN, LAST_HOURS } from './freshness';
import type { MapShape } from './shapes';
import { dedupeSpots } from './dedupe';
import { floorInside } from './venueFloor';
import { withSex } from './toiletSex';
import type { Category, EventCard, EventRow, Genre, Report, ReportOption, Spot, SpotStatus } from './types';

const CARD_SELECT = `SELECT e.*, g.name AS genre_name, g.icon AS genre_icon, g.slug AS genre_slug, g.color AS genre_color
  FROM events e JOIN genres g ON g.id = e.genre_id`;

export function listGenres(): Promise<Genre[]> {
  return q<Genre>('SELECT * FROM genres ORDER BY sort, id');
}

/**
 * 直近のイベントを先に出す並び順（運営者の判断・2026-11）：開催中（期間が30日以内の短いもの）→ 開催が近い順。
 * 何か月も続く長期開催のもの（通年の展示・長いイルミネーションなど）は「30日先に始まる」扱いにして、直近のイベントの後ろに回す。
 * 運営者の判断・2026-12：期間が3日以上（初日から最終日まで3日以上＝終了日−開始日が2日以上）のものは検索の優先度を下げ、
 * 1〜2日のイベントをすべて先に出す。そのなかでも期間の短いもの（日数の少ないもの）を先にする。
 * 並び：①1〜2日のもの→3日以上のもの ②開催中→開催が近い順 ③期間の短い順 ④開始日。
 * 日付はサーバーで作った YYYY-MM-DD をそのまま SQL に書く（利用者の入力は入らない）。
 */
export function nearOrder() {
  const t = todayJST(), t30 = addDays(t, 30);
  const span = `(e.end_date::date - e.start_date::date)`; // 0＝1日だけ
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t) || !/^\d{4}-\d{2}-\d{2}$/.test(t30)) return `(${span} >= 2), e.start_date, ${span}, e.start_date`;
  return `(${span} >= 2), CASE WHEN e.start_date <= '${t}' THEN (CASE WHEN ${span} > 30 THEN '${t30}' ELSE '${t}' END) ELSE e.start_date END, ${span}, e.start_date`;
}
/** 一覧の初期表示に出す範囲（これより先のイベントは「もっと先のイベント」にまとめる） */
export const NEAR_DAYS = 90;

export type SearchParams = { q?: string; genre?: string; pref?: string; when?: string; date?: string; limit?: number; includePast?: boolean };

/** イベント検索。期間は「重なり」で判定（開始日 <= 範囲終了 かつ 終了日 >= 範囲開始）。 */
/**
 * 本番では、動作確認用のサンプル（架空のイベント）を一覧・検索・トップに出さない（初めて来た人が架空のイベントを見ないように）。
 * ローカル開発では出す。本番でも見たいときは環境変数 SHOW_SAMPLES=1。サンプルのページ自体は URL を直接開けば見られる（noindex）。
 */
export const HIDE_SAMPLES = !!process.env.VERCEL && process.env.SHOW_SAMPLES !== '1';
const NO_SAMPLE = HIDE_SAMPLES ? ' AND e.is_sample = 0' : '';

export async function searchEvents(p: SearchParams): Promise<EventCard[]> {
  // 「○○ 駐車場」「○○の混雑」などの言葉は外して名前で探し、無ければ2文字の切れ端でゆるく探す（運営者の依頼 2026-12）
  const words = p.q?.trim() ? strictWords(p.q) : [];
  const hit = await searchEventsBy(p, words, false);
  if (hit.length || !words.length) return hit;
  const norm = (s: string) => s.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
  const cands = await searchEventsBy({ ...p, limit: 300 }, words, true);
  return cands.filter((e) => looseMatch(norm(`${e.name}${e.venue_name}${e.city}${e.prefecture}`), words.map(norm))).slice(0, p.limit ?? 50);
}

function searchEventsBy(p: SearchParams, words: string[], loose: boolean): Promise<EventCard[]> {
  const where: string[] = ['e.published = 1' + NO_SAMPLE];
  const args: Param[] = [];
  const arg = (v: Param) => { args.push(v); return `$${args.length}`; };
  const today = todayJST();
  let range: [string, string] | null = null;
  if (p.date) range = [p.date, p.date];
  else if (p.when === 'today') range = [today, today];
  else if (p.when === 'weekend') range = weekendRange(today);
  if (range) where.push(`e.start_date <= ${arg(range[1])} AND e.end_date >= ${arg(range[0])}`);
  if (!p.includePast) where.push(`e.end_date >= ${arg(today)}`); // 終わったイベントは出さない（日付を指定したときも）
  if (p.when === 'upcoming') where.push(`e.start_date > ${arg(today)}`);
  if (p.when === 'near') where.push(`e.start_date <= ${arg(addDays(today, NEAR_DAYS))}`);
  if (p.when === 'later') where.push(`e.start_date > ${arg(addDays(today, NEAR_DAYS))}`);
  const like = (word: string) => arg(`%${word.replace(/[\\%_]/g, (c) => '\\' + c)}%`);
  const col = (w: string) => `(e.name ILIKE ${w} OR e.venue_name ILIKE ${w} OR e.city ILIKE ${w} OR e.prefecture ILIKE ${w} OR e.summary ILIKE ${w})`;
  if (words.length && !loose) for (const word of words) where.push(col(like(word)));
  // ゆるい照合の候補：どれかの2文字の切れ端を含むもの（最後の絞り込みは searchEvents で）
  if (words.length && loose) { const bg = [...new Set(words.flatMap(bigrams))].slice(0, 12); if (bg.length) where.push(`(${bg.map((b) => col(like(b))).join(' OR ')})`); }
  if (p.genre) where.push(`g.slug = ${arg(p.genre)}`);
  if (p.pref) where.push(`e.prefecture = ${arg(p.pref)}`);
  return q<EventCard>(`${CARD_SELECT} WHERE ${where.join(' AND ')}
    ORDER BY e.status = 'canceled', ${nearOrder()}, e.id LIMIT ${arg(p.limit ?? 50)}`, args);
}

/** カード・タイトル用の「このページで分かること」：載っている駐車場・トイレの数（臨時・仮設は別に）と最新の投稿の時刻 */
export type CardFacts = { /** 館内図のある会場 */ inside?: boolean; parking: number; toilet: number; shuttle: number; tempParking: number; tempToilet: number; tempShuttle: number; last: number | null };
export const EMPTY_FACTS: CardFacts = { parking: 0, toilet: 0, shuttle: 0, tempParking: 0, tempToilet: 0, tempShuttle: 0, last: null };
export async function cardFacts(eventIds: number[]): Promise<Map<number, CardFacts>> {
  const out = new Map<number, CardFacts>();
  const ids = [...new Set(eventIds)].filter((n) => Number.isInteger(n));
  if (!ids.length) return out;
  const ph = ids.map((_, i) => `$${i + 1}`).join(', ');
  // 来場者のピン（未確認のことがある）・かんたん表示の決まった項目（generic。ただし公式の臨時・仮設で位置が未確認のものは数える）は数えない。
  // 詳細ページと同じく、同じ種類が同じ場所に重なったものは1つに数える（lib/dedupe.ts）
  const [rows, lasts, reported] = await Promise.all([
    q<Spot & { cat_slug: string }>(
      `SELECT s.*, c.slug AS cat_slug FROM spots s JOIN spot_categories c ON c.id = s.category_id JOIN events e ON e.id = s.event_id
       WHERE s.event_id IN (${ph}) AND s.source NOT IN ('user', 'venue_off') AND (s.generic = 0 OR s.source = 'official_temp') AND c.slug IN ('parking', 'toilet', 'shuttle')
         AND position(c.slug in COALESCE(e.hide_cats, '')) = 0`, ids),
    q<{ event_id: number; last: string }>(`SELECT event_id, MAX(created_at) AS last FROM reports WHERE hidden = 0 AND event_id IN (${ph}) GROUP BY event_id`, ids),
    q<{ spot_id: number }>(`SELECT DISTINCT spot_id FROM reports WHERE hidden = 0 AND event_id IN (${ph})`, ids),
  ]);
  const get = (id: number) => { let f = out.get(id); if (!f) { f = { ...EMPTY_FACTS }; out.set(id, f); } return f; };
  const rep = new Set(reported.map((r) => r.spot_id));
  for (const id of ids) {
    for (const sp of dedupeSpots(rows.filter((r) => r.event_id === id), rep) as (Spot & { cat_slug: string })[]) {
      if (floorInside(sp)) { get(id).inside = true; continue; } // 館内図だけのトイレ
      const f = get(id);
      const k = sp.cat_slug as 'parking' | 'toilet' | 'shuttle';
      f[k] += 1;
      if (sp.source === 'official_temp' && !/常設/.test(sp.note)) f[k === 'parking' ? 'tempParking' : k === 'toilet' ? 'tempToilet' : 'tempShuttle'] += 1;
    }
  }
  for (const r of lasts) get(r.event_id).last = Number(r.last) || null;
  return out;
}

/** URL用IDの並び順のまま、イベントのカードを取る（英語版の検索結果など） */
export async function eventsBySlugs(slugs: string[]): Promise<EventCard[]> {
  if (!slugs.length) return [];
  const rows = await q<EventCard>(`${CARD_SELECT} WHERE e.published = 1 AND e.slug IN (${slugs.map((_, i) => `$${i + 1}`).join(', ')})`, slugs);
  return slugs.map((sl) => rows.find((r) => r.slug === sl)).filter((x): x is EventCard => !!x);
}

export function featuredEvents(): Promise<EventCard[]> {
  return q<EventCard>(`${CARD_SELECT} WHERE e.published = 1${NO_SAMPLE} AND e.is_featured = 1 AND e.end_date >= $1
    ORDER BY e.start_date LIMIT 10`, [todayJST()]);
}

/** 直近1時間の投稿が多いイベント（＝今盛り上がっている） */
export function liveEvents(): Promise<EventCard[]> {
  return q<EventCard>(`SELECT e.*, g.name AS genre_name, g.icon AS genre_icon, g.slug AS genre_slug, g.color AS genre_color, COUNT(r.id)::int AS live_count
    FROM events e JOIN genres g ON g.id = e.genre_id JOIN reports r ON r.event_id = e.id AND r.hidden = 0 AND r.created_at >= $1
    WHERE e.published = 1${NO_SAMPLE} GROUP BY e.id, g.id ORDER BY live_count DESC LIMIT 10`, [Date.now() - 3600_000]);
}

/**
 * イベントごとの「いまの状況」。地点ごとの最新の投稿のうち、新しい（FRESH_MIN 分以内）ものを
 * 新しい順に最大 perEvent 件返す。
 */
export async function latestSpotStatuses(eventIds: number[], perEvent = 3): Promise<Record<number, SpotStatus[]>> {
  const ids = eventIds.filter(Number.isInteger);
  if (ids.length === 0) return {};
  const now = Date.now();
  const rows = await q<SpotStatus & { value: string; who: string; sex: string }>(`SELECT r.event_id, r.spot_id, s.name AS spot_name,
      c.slug AS cat_slug, c.icon AS cat_icon, r.value, r.label, r.level, r.created_at, r.client_id AS who, r.sex
    FROM reports r JOIN spots s ON s.id = r.spot_id JOIN spot_categories c ON c.id = s.category_id
    WHERE s.source <> 'venue_off' AND r.hidden = 0 AND r.created_at >= $1 AND r.event_id IN (${ids.map((_, i) => `$${i + 2}`).join(', ')})`, [now - FRESH_MIN * 60_000, ...ids]);
  // 地点ごとに多数決（1人1票・トイレは女性用と男性用を分ける）
  const bySpot = new Map<string, typeof rows>();
  for (const r of rows) { const k = `${r.spot_id}${r.sex}`; (bySpot.get(k) ?? bySpot.set(k, []).get(k)!).push(r); }
  const picked: SpotStatus[] = [];
  for (const list of bySpot.values()) {
    const c = consensus(list.map((r) => ({ ...r, created_at: Number(r.created_at) })), now);
    if (c && !c.stale) {
      const { value: _v, who: _w, sex, ...rest } = c.report; // eslint-disable-line @typescript-eslint/no-unused-vars
      picked.push({ ...rest, spot_name: withSex(rest.spot_name, sex) });
    }
  }
  const out: Record<number, SpotStatus[]> = {};
  for (const r of picked.sort((a, b) => Number(b.created_at) - Number(a.created_at))) {
    const list = (out[r.event_id] ??= []);
    if (list.length < perEvent) list.push(r);
  }
  return out;
}

export async function prefectureCounts(): Promise<Record<string, number>> {
  const rows = await q<{ prefecture: string; n: number }>(`SELECT prefecture, COUNT(*)::int AS n FROM events
    WHERE published = 1 AND end_date >= $1 GROUP BY prefecture`, [todayJST()]);
  return Object.fromEntries(rows.map((r) => [r.prefecture, r.n]));
}

/** 古いURL（変更前のスラッグ）なら、いまのスラッグを返す */
export async function redirectedSlug(slug: string): Promise<string | null> {
  const r = await one<{ slug: string }>('SELECT e.slug FROM slug_redirects r JOIN events e ON e.id = r.event_id WHERE r.old_slug = $1', [slug]);
  return r && r.slug !== slug ? r.slug : null;
}

// 1回の表示の中では使い回す（ページ本体・title などの情報・共有画像で同じイベントを何度も読まない）
export const getEventBySlug = cache((slug: string): Promise<EventCard | undefined> => one<EventCard>(`${CARD_SELECT} WHERE e.slug = $1`, [slug]));

export function getEventById(id: number): Promise<EventRow | undefined> {
  return Number.isInteger(id) ? one<EventRow>('SELECT * FROM events WHERE id = $1', [id]) : Promise.resolve(undefined);
}

type CatRow = Omit<Category, 'options'> & { options_json: string | null };
function toCategory(r: CatRow): Category {
  const { options_json, ...rest } = r;
  return { ...rest, options: options_json ? (JSON.parse(options_json) as ReportOption[]) : [] };
}

export async function listCategories(): Promise<Category[]> {
  return (await q<CatRow>(`SELECT c.*, rt.options AS options_json FROM spot_categories c
    LEFT JOIN report_types rt ON rt.id = c.report_type_id ORDER BY c.sort, c.id`)).map(toCategory);
}

/** イベントで使うカテゴリ: イベント個別設定があればそれ、無ければジャンル既定 */
export async function eventCategories(eventId: number, genreId: number): Promise<Category[]> {
  const own = await q<CatRow>(`SELECT c.*, rt.options AS options_json FROM spot_categories c JOIN event_categories ec ON ec.category_id = c.id
    LEFT JOIN report_types rt ON rt.id = c.report_type_id WHERE ec.event_id = $1 ORDER BY c.sort, c.id`, [eventId]);
  const rows = own.length > 0 ? own
    : await q<CatRow>(`SELECT c.*, rt.options AS options_json FROM spot_categories c JOIN genre_categories gc ON gc.category_id = c.id
        LEFT JOIN report_types rt ON rt.id = c.report_type_id WHERE gc.genre_id = $1 ORDER BY c.sort, c.id`, [genreId]);
  return rows.map(toCategory);
}

/** 'venue_off'＝管理画面で消した館内図のトイレ（lib/venueFloor.ts の setVenueFloor）。どのページにも出さない */
export function eventSpots(eventId: number): Promise<Spot[]> {
  return q<Spot>(`SELECT * FROM spots WHERE event_id = $1 AND source <> 'venue_off' ORDER BY sort, id`, [eventId]);
}

/** リアルタイム表示用の投稿（非表示を除く直近 FEED_HOURS 時間）。トイレは、場所と男女ごとの最後の1件を LAST_HOURS 時間まで残す */
/** 投稿者の見分け用ハッシュの塩（匿名IDを外から逆算できないように） */
const WHO_SALT = process.env.IP_HASH_SALT || process.env.ADMIN_SECRET || 'evenow-who';

export function recentReports(eventId: number, cid?: string | null): Promise<Report[]> {
  if (!Number.isInteger(eventId)) return Promise.resolve([]);
  // mine: 閲覧しているブラウザ自身の投稿か（匿名IDは返さず、真偽だけを返す）
  return q<Report>(`SELECT id, event_id, spot_id, value, label, level, created_at, flag_count, sex, (client_id = $3) AS mine,
      substr(md5(client_id || $4), 1, 10) AS who FROM reports
    WHERE event_id = $1 AND hidden = 0 AND (created_at >= $2 OR id IN (SELECT DISTINCT ON (r.spot_id, r.sex) r.id FROM reports r
      JOIN spots s ON s.id = r.spot_id JOIN spot_categories c ON c.id = s.category_id AND c.slug = 'toilet'
      WHERE r.event_id = $1 AND r.hidden = 0 AND r.created_at >= $5 ORDER BY r.spot_id, r.sex, r.created_at DESC)) ORDER BY created_at DESC LIMIT 300`,
    [eventId, Date.now() - FEED_HOURS * 3600_000, cid ?? '', WHO_SALT, Date.now() - LAST_HOURS * 3600_000]);
}

/**
 * 前回の開催の「いまと同じ時刻ごろ」の実際の投稿（毎年開催で同じURLを使うイベント・2026-12）。
 * 前回＝今回の初日より30日以上前の、いちばん新しい投稿の日。その日の、いまの時刻の前後1時間の投稿を地点ごとにまとめる（推測はしない）。
 */
export type PrevItem = { spotId: number; name: string; label: string; level: number; n: number };
export async function prevEditionNow(eventId: number, startDate: string, now = Date.now()): Promise<{ day: string; hour: number; items: PrevItem[] } | null> {
  if (!Number.isInteger(eventId) || !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) return null;
  const startMs = Date.parse(`${startDate}T00:00:00+09:00`);
  const last = await one<{ m: string | null }>('SELECT MAX(created_at) AS m FROM reports WHERE event_id = $1 AND hidden = 0 AND created_at < $2', [eventId, startMs - 30 * 86400_000]);
  if (!last?.m) return null;
  const day = todayJST(Number(last.m));
  const dayStart = Date.parse(`${day}T00:00:00+09:00`);
  const nowMin = Math.floor(((now - Date.parse(`${todayJST(now)}T00:00:00+09:00`)) / 60000));
  const rows = await q<{ spot_id: number; name: string; sex: string; label: string; level: number; n: number }>(
    `SELECT r.spot_id, s.name, r.sex, r.label, r.level, COUNT(*)::int AS n FROM reports r JOIN spots s ON s.id = r.spot_id
     WHERE s.source <> 'venue_off' AND r.event_id = $1 AND r.hidden = 0 AND r.created_at BETWEEN $2 AND $3 GROUP BY r.spot_id, s.name, r.sex, r.label, r.level`,
    [eventId, dayStart + (nowMin - 60) * 60000, dayStart + (nowMin + 60) * 60000]);
  if (!rows.length) return null;
  // 地点ごとに、いちばん多かった状況（同じ数なら混んでいるほう）
  const by = new Map<string, PrevItem>();
  const total = new Map<string, number>();
  for (const r of rows) {
    const k = `${r.spot_id}${r.sex}`; // トイレは女性用と男性用を分ける
    total.set(k, (total.get(k) ?? 0) + r.n);
    const cur = by.get(k);
    if (!cur || r.n > cur.n || (r.n === cur.n && r.level > cur.level)) by.set(k, { spotId: r.spot_id, name: withSex(r.name.replace(/（会場から[^）]*）$/, '').trim(), r.sex), label: r.label, level: r.level, n: r.n });
  }
  const items = [...by].map(([k, x]) => ({ ...x, n: total.get(k) ?? x.n })).sort((a, b) => b.n - a.n).slice(0, 4);
  return { day, hour: Math.floor(nowMin / 60), items };
}

/** 簡易マップの図形（エリア・線） */
export async function eventShapes(eventId: number): Promise<MapShape[]> {
  const rows = await q<Omit<MapShape, 'coords'> & { coords: string }>('SELECT * FROM map_shapes WHERE event_id = $1 ORDER BY sort, id', [eventId]);
  return rows.map((r) => ({ ...r, coords: JSON.parse(r.coords) as [number, number][] }));
}
