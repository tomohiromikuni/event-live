import { q } from '@/lib/db';
import { todayJST, addDays } from '@/lib/dates';
import { getSetting } from '@/lib/collect/run';
import { BIG_EVENT_SQL } from '@/lib/tempFacilities';
import { yearEndSql, yearEndWindow } from '@/lib/priority';
import { newYearSeason, NEWYEAR_PATH } from '@/lib/areas';
import { orderForIndex } from '@/lib/indexRank';
import { siteUrl } from '@/lib/site';
import { IndexList } from './IndexRow';

// Search Console（ドメインのプロパティ evenow.jp）。運営者の依頼 2026-12：ホームから開けるように・URL検査はURLを入れた状態で開く
export const INDEX_DAILY = 10;
const SC_PROP = 'sc-domain:evenow.jp';
export const SC_HOME = `https://search.google.com/search-console?resource_id=${encodeURIComponent(SC_PROP)}`;
const scInspect = (url: string) => `https://search.google.com/search-console/inspect?resource_id=${encodeURIComponent(SC_PROP)}&id=${encodeURIComponent(url)}`;

/**
 * Google に登録をお願いするページ（毎日10件（2026-12 に3件から増やした・URL検査の回数には Google 側の上限があるため、増やしすぎない）・運営者の判断 2026-12）。
 * Search Console の「URL検査」に貼り、「インデックス登録をリクエスト」を押してもらう（Google の API は求人・ライブ配信専用で使えないため手作業）。
 * 選び方：年末年始の特集のページ（7日に1回）→ 開催の1週間前の期限に間に合うものを先に（期限の近い順の決まりは lib/indexRank.ts の orderForIndex）。12/20〜1/10はクリスマス・イルミネーションを出さない。数日で終わるものは登録が間に合わないため出さない（2026-12）。公開中・開催60日以内。押した時点で済み・30日間出さない。
 */
/** 今日お願いするページ（1日10件・済みにした分は消え、次の日まで補充しない＝運営者の依頼 2026-12）。パソコン版のホームとスマホの管理ページで共用 */
export async function indexRequestState() {
  const today = todayJST();
  const done = JSON.parse(await getSetting('gsc_requested', '{}')) as Record<string, string>;
  const doneToday = Object.values(done).filter((d) => d === today).length;
  // 「次の10件を出す」を押した分（その日だけ・運営者の依頼 2026-12）
  const more = JSON.parse(await getSetting('gsc_more', '{}')) as { day?: string; n?: number };
  const left = Math.max(0, INDEX_DAILY + (more.day === today ? more.n ?? 0 : 0) - doneToday);
  const recent = new Set(Object.entries(done).filter(([, d]) => d >= addDays(today, -30)).map(([s]) => s));
  const all = (await q<{ slug: string; name: string; start_date: string; big: boolean }>(`SELECT e.slug, e.name, e.start_date, ${BIG_EVENT_SQL} AS big FROM events e
    WHERE e.published = 1 AND e.is_sample = 0 AND e.end_date >= $1 AND e.start_date <= $2
      AND ((e.start_date <= $7 AND e.end_date >= $6) OR e.end_date >= $5)
    ORDER BY (e.start_date <= $7 AND e.end_date >= $6) DESC, ${yearEndSql('$3', '$4')} DESC, ${BIG_EVENT_SQL} DESC, e.start_date, e.id LIMIT 400`, [today, addDays(today, 60), ...yearEndWindow(today), addDays(today, 7), `${yearEndWindow(today)[0].slice(0, 4)}-12-29`, `${Number(yearEndWindow(today)[0].slice(0, 4)) + 1}-01-03`]).catch(() => [])).filter((r) => !recent.has(r.slug));
  const ordered = orderForIndex(all, today, yearEndWindow(today));
  // 開催の1週間前まで、あと1週間以内のもの（毎日の件数で間に合うかを見えるように・運営者の依頼 2026-12）
  const urgent = ordered.filter((r) => r.daysLeft >= 0 && r.daysLeft <= 7).length;
  const rows = ordered.slice(0, left);
  const base = siteUrl();
  const out = rows.map((r) => ({ ...r, url: `${base}/events/${r.slug}`, inspect: scInspect(`${base}/events/${r.slug}`) }));
  // 年末年始の特集は先頭に（1ページの登録で、つながっている年末年始のイベントをまとめて見つけてもらう・7日に1回・2026-12）
  const hub = `page:${NEWYEAR_PATH}`;
  if (left > 0 && newYearSeason(today) && !(done[hub] && done[hub] >= addDays(today, -6))) {
    const url = `${base}${NEWYEAR_PATH}`;
    out.unshift({ slug: hub, name: '年末年始の特集（いちばん先に）', start_date: today, big: true, rank: 1, daysLeft: -1, url, inspect: scInspect(url) });
  }
  return { doneToday, urgent, rows: out.slice(0, left) };
}
export async function indexRequestRows() { return (await indexRequestState()).rows; }

export default async function IndexRequests() {
  const { rows, doneToday, urgent } = await indexRequestState();
  if (!rows.length && !doneToday) return null;
  return (
    <div className="panel small" style={{ margin: '8px 0 12px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <strong>🔎 今日 Google に登録をお願いするページ（{INDEX_DAILY}件）</strong>
        <a className="btn small" href={SC_HOME} target="_blank" rel="noopener noreferrer">Search Console を開く ↗</a>
      </div>
      <p className="muted small" style={{ margin: '4px 0 6px' }}>
        「🔎 検査を開く」を押す（URL を入れた状態で Search Console が開きます）→「インデックス登録をリクエスト」を押す。開かないときは「📋 コピー」して Search Console の上の検索欄に貼ってください。どちらも押した時点で済みになって消えます（1日{INDEX_DAILY}件・30日間は同じページを出しません）。
      </p>
      {urgent > 0 && <p className="small" style={{ margin: '0 0 6px', fontWeight: 800, color: urgent > INDEX_DAILY * 7 ? '#b91c1c' : '#b45309' }}>⏰ 開催の1週間前の期限が、あと1週間以内のページ：のこり{urgent}件（期限の近いものから並んでいます）</p>}
      <IndexList rows={rows} />
    </div>
  );
}
