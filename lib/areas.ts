import 'server-only';
import { q } from './db';
import { addDays, todayJST } from './dates';
import { HIDE_SAMPLES, NEAR_DAYS, nearOrder } from './queries';
import { LONG_SQL, yearEndSql, yearEndWindow } from './priority';
import { NY_NAME_RE, XMAS_NAME_RE } from './indexRank';
import { PREFECTURES } from './prefectures';
import type { EventCard } from './types';

/**
 * 都道府県のページ（`/areas/<都道府県>`）と年末年始の特集（`/newyear`）（運営者の判断・2026-12：サイトの中のリンクを増やして、
 * 各イベントのページを検索で上がりやすくする。「初詣 駐車場 東京」のようにイベント名を知らない人の検索も拾う）。
 * 載せるのは公開中（＝現地の状況を投稿できる）イベントだけ。ただのイベント一覧（ポータル）にはしない。
 */
export const areaPath = (pref: string) => `/areas/${encodeURIComponent(pref)}`;
export const NEWYEAR_PATH = '/newyear';
const NO_SAMPLE = HIDE_SAMPLES ? ' AND e.is_sample = 0' : '';
const SELECT = `SELECT e.*, g.name AS genre_name, g.icon AS genre_icon, g.slug AS genre_slug, g.color AS genre_color
  FROM events e JOIN genres g ON g.id = e.genre_id`;

/** その都道府県の開催中・これから（90日以内）の公開イベント */
export function areaEvents(pref: string, limit = 60): Promise<EventCard[]> {
  const t = todayJST();
  return q<EventCard>(`${SELECT} WHERE e.published = 1${NO_SAMPLE} AND e.prefecture = $1 AND e.end_date >= $2 AND e.start_date <= $3
    ORDER BY e.status = 'canceled', ${nearOrder()}, e.id LIMIT ${Math.max(1, Math.min(200, limit))}`, [pref, t, addDays(t, NEAR_DAYS)]);
}

/** 新しく載せたイベント（Google が新しいページを早く見つけられるように、トップから1回で行けるページからリンクする・2026-12） */
export async function newestEvents(limit = 30): Promise<{ slug: string; name: string; prefecture: string; start_date: string }[]> {
  return q(`SELECT slug, name, prefecture, start_date FROM events e WHERE e.published = 1${NO_SAMPLE} AND e.status <> 'canceled' AND e.start_date >= $1
    ORDER BY e.created_at DESC, e.id DESC LIMIT ${limit}`, [todayJST()]);
}

/** 都道府県ごとの件数（開催中・これから90日以内の公開イベント）。0件の県は入らない */
export async function areaCounts(): Promise<Map<string, number>> {
  const t = todayJST();
  const rows = await q<{ pref: string; n: number }>(`SELECT e.prefecture AS pref, COUNT(*)::int AS n FROM events e
    WHERE e.published = 1${NO_SAMPLE} AND e.end_date >= $1 AND e.start_date <= $2 GROUP BY e.prefecture`, [t, addDays(t, NEAR_DAYS)]).catch(() => []);
  return new Map(rows.filter((r) => PREFECTURES.includes(r.pref) && r.n > 0).map((r) => [r.pref, Number(r.n)]));
}

/** 特集を出す時期（11/20〜1/10）。それ以外は特集ページを検索エンジンに出さない */
export function newYearSeason(today = todayJST()): boolean {
  const md = today.slice(5);
  return md >= '11-20' || md <= '01-10';
}
/** 特集の年（「2027年 初詣」の2027） */
export const newYearYear = (today = todayJST()) => Number(yearEndWindow(today)[1].slice(0, 4));

/**
 * 年末年始（12/20〜1/10 に重なる）の公開イベント。何十日も続くイルミネーションなどは除く（年末年始の行事ではないため）。
 * 初詣・年越しの名前のものは期間が長くても入れる（「成田山の初詣 12/31〜1/31」が外れていた）・クリスマスは入れない・参拝者の多い名所を先に（2026-12）
 */
export async function newYearEvents(): Promise<EventCard[]> {
  const t = todayJST();
  const [a, b] = yearEndWindow(t);
  const rows = await q<EventCard & { long: boolean }>(`${SELECT.replace('SELECT e.*,', `SELECT e.*, ${LONG_SQL} AS long,`)} WHERE e.published = 1${NO_SAMPLE} AND e.end_date >= $1 AND ${yearEndSql('$2', '$3')}
      AND e.end_date > $4 AND e.status <> 'canceled'
    ORDER BY e.special DESC, e.start_date, (e.end_date::date - e.start_date::date), e.id LIMIT 600`, [t, a, b, `${a.slice(0, 4)}-12-25`]).catch(() => []);
  return rows.filter((e) => NY_NAME_RE.test(e.name) || (!e.long && !XMAS_NAME_RE.test(e.name)));
}
