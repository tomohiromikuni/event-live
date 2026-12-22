import { q } from '@/lib/db';
import { todayJST, addDays } from '@/lib/dates';
import { getSetting } from '@/lib/collect/run';
import { BIG_EVENT_SQL } from '@/lib/tempFacilities';
import { yearEndSql, yearEndWindow } from '@/lib/priority';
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
 * 選び方：公開中・終わっていない・開催が45日以内のうち、まだ3日以上先まで開催しているもの（これから始まるもの・期間の長い開催中のもの。当日に検索で上がっているように・2026-12）→ 年越し（12/29〜1/3にかかるもの＝初詣・カウントダウン）を最優先 → 年末年始 → 大きいイベント → 開催が近い順。「🔎 検査を開く」「📋 コピー」を押した時点で済み（2026-12）・30日間出さない。
 */
/** 今日お願いするページ（1日10件・済みにした分は消え、次の日まで補充しない＝運営者の依頼 2026-12）。パソコン版のホームとスマホの管理ページで共用 */
export async function indexRequestState() {
  const today = todayJST();
  const done = JSON.parse(await getSetting('gsc_requested', '{}')) as Record<string, string>;
  const doneToday = Object.values(done).filter((d) => d === today).length;
  const left = Math.max(0, INDEX_DAILY - doneToday);
  const recent = new Set(Object.entries(done).filter(([, d]) => d >= addDays(today, -30)).map(([s]) => s));
  const rows = (await q<{ slug: string; name: string; start_date: string; big: boolean }>(`SELECT e.slug, e.name, e.start_date, ${BIG_EVENT_SQL} AS big FROM events e
    WHERE e.published = 1 AND e.is_sample = 0 AND e.end_date >= $1 AND e.start_date <= $2
      AND ((e.start_date <= $7 AND e.end_date >= $6) OR e.end_date >= $5)
    ORDER BY (e.start_date <= $7 AND e.end_date >= $6) DESC, (e.end_date >= $5) DESC, ${yearEndSql('$3', '$4')} DESC, ${BIG_EVENT_SQL} DESC, e.start_date LIMIT 400`, [today, addDays(today, 45), ...yearEndWindow(today), addDays(today, 7), `${yearEndWindow(today)[0].slice(0, 4)}-12-29`, `${Number(yearEndWindow(today)[0].slice(0, 4)) + 1}-01-03`]).catch(() => [])).filter((r) => !recent.has(r.slug)).slice(0, left);
  const base = siteUrl();
  return { doneToday, rows: rows.map((r) => ({ ...r, url: `${base}/events/${r.slug}`, inspect: scInspect(`${base}/events/${r.slug}`) })) };
}
export async function indexRequestRows() { return (await indexRequestState()).rows; }

export default async function IndexRequests() {
  const { rows, doneToday } = await indexRequestState();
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
      <IndexList rows={rows} />
    </div>
  );
}
