import { q } from '@/lib/db';
import { todayJST, addDays } from '@/lib/dates';
import { getSetting } from '@/lib/collect/run';
import { BIG_EVENT_SQL } from '@/lib/tempFacilities';
import { yearEndSql, yearEndWindow } from '@/lib/priority';
import { siteUrl } from '@/lib/site';
import { markIndexRequested } from './actions';
import CopyButton from '@/components/admin/CopyButton';

// Search Console（ドメインのプロパティ evenow.jp）。運営者の依頼 2026-12：ホームから開けるように・URL検査はURLを入れた状態で開く
const SC_PROP = 'sc-domain:evenow.jp';
const SC_HOME = `https://search.google.com/search-console?resource_id=${encodeURIComponent(SC_PROP)}`;
const scInspect = (url: string) => `https://search.google.com/search-console/inspect?resource_id=${encodeURIComponent(SC_PROP)}&id=${encodeURIComponent(url)}`;

/**
 * Google に登録をお願いするページ（毎日3件・運営者の判断 2026-12）。
 * Search Console の「URL検査」に貼り、「インデックス登録をリクエスト」を押してもらう（Google の API は求人・ライブ配信専用で使えないため手作業）。
 * 選び方：公開中・終わっていない・開催が45日以内のうち、まだ3日以上先まで開催しているもの（これから始まるもの・期間の長い開催中のもの。当日に検索で上がっているように・2026-12）→ 年末年始 → 大きいイベント → 開催が近い順。押したものは30日間出さない。
 */
export default async function IndexRequests() {
  const today = todayJST();
  const done = JSON.parse(await getSetting('gsc_requested', '{}')) as Record<string, string>;
  const recent = new Set(Object.entries(done).filter(([, d]) => d >= addDays(today, -30)).map(([s]) => s));
  const rows = (await q<{ slug: string; name: string; start_date: string; big: boolean }>(`SELECT e.slug, e.name, e.start_date, ${BIG_EVENT_SQL} AS big FROM events e
    WHERE e.published = 1 AND e.is_sample = 0 AND e.end_date >= $1 AND e.start_date <= $2
    ORDER BY (e.end_date >= $5) DESC, ${yearEndSql('$3', '$4')} DESC, ${BIG_EVENT_SQL} DESC, e.start_date LIMIT 60`, [today, addDays(today, 45), ...yearEndWindow(today), addDays(today, 3)]).catch(() => [])).filter((r) => !recent.has(r.slug)).slice(0, 3);
  if (!rows.length) return null;
  const base = siteUrl();
  return (
    <div className="panel small" style={{ margin: '8px 0 12px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <strong>🔎 今日 Google に登録をお願いするページ（3件）</strong>
        <a className="btn small" href={SC_HOME} target="_blank" rel="noopener noreferrer">Search Console を開く ↗</a>
      </div>
      <p className="muted small" style={{ margin: '4px 0 6px' }}>
        「🔎 検査を開く」を押す（URL を入れた状態で Search Console が開きます）→「インデックス登録をリクエスト」を押す → ここに戻って「済み」を押す（30日間は出しません）。開かないときは「📋 コピー」して Search Console の上の検索欄に貼ってください。
      </p>
      {rows.map((r) => (
        <form key={r.slug} action={markIndexRequested} style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '4px 0', flexWrap: 'wrap' }}>
          <input type="hidden" name="slug" value={r.slug} />
          <span style={{ fontWeight: 800 }}>{r.big ? '⭐ ' : ''}{r.name}</span>
          <input readOnly value={`${base}/events/${r.slug}`} style={{ flex: '1 1 260px', fontSize: 12 }} />
          <a className="btn small" href={scInspect(`${base}/events/${r.slug}`)} target="_blank" rel="noopener noreferrer">🔎 検査を開く</a>
          <CopyButton text={`${base}/events/${r.slug}`} />
          <button type="submit" className="btn small">済み</button>
        </form>
      ))}
    </div>
  );
}
