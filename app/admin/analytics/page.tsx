import Link from 'next/link';
import { q } from '@/lib/db';
import { cookies } from 'next/headers';
import { toggleStaffDevice } from '../actions';
import { STAFF_COOKIE } from '@/lib/staff';
import { addDays, todayJST } from '@/lib/dates';
import { eventTag } from '@/lib/hashtags';
import { lookupQuery } from './actions';

export const dynamic = 'force-dynamic';

/** 直近1週間だけ見る（運営者の依頼 2026-12：それより前は見られなくてよい） */
const DAYS = 7;

/**
 * アナリティクス（EVENOW が自分で記録している数字だけ。推測値は出さない）
 * - 閲覧数：イベントページが開かれた回数（ブラウザで表示されたときだけ。検索ロボット・管理者は数えない）／見た人の数＝同じ人は1日1回だけ数える
 * - 人気のイベントは 開催中／これから／終わった（過去）に分け、閲覧数の多い順に10件ずつ（運営者の依頼 2026-12）
 * - 投稿：来場者のワンタップ投稿（非表示にしたものを除く）
 * - 検索：サイト内検索で使われた言葉／共有：共有ボタンと共有リンクからの訪問
 * Google 検索での表示回数・クリック数は Google Search Console で見る。
 */
const FOLDERS = [
  { key: 'now', label: '開催中' },
  { key: 'soon', label: 'これから' },
  { key: 'past', label: '終わったイベント（過去）' },
] as const;
const PER_PAGE = 10;

export default async function Analytics({ searchParams }: { searchParams: Promise<{ f?: string; page?: string }> }) {
  const { f, page } = await searchParams;
  const folder = FOLDERS.find((x) => x.key === f) ?? FOLDERS[0];
  const pageNo = Math.max(1, Math.floor(Number(page) || 1));
  const period = { days: DAYS };
  const today = todayJST();
  const sinceDay = addDays(today, -(period.days - 1));
  const sinceMs = Date.parse(`${sinceDay}T00:00:00+09:00`);
  const prevDay = addDays(sinceDay, -period.days), prevMs = Date.parse(`${prevDay}T00:00:00+09:00`);

  const [[sum], [prev], daily, top, words, zero, [share], [inq], sources, thin, quiet, rise, lookups] = await Promise.all([
    q<{ views: number; visitors: number; posts: number; posters: number }>(`SELECT
      (SELECT COALESCE(SUM(views), 0)::int FROM event_views WHERE day >= $1) AS views,
      (SELECT COALESCE(SUM(visitors), 0)::int FROM event_views WHERE day >= $1) AS visitors,
      (SELECT COUNT(*)::int FROM reports WHERE hidden = 0 AND created_at >= $2 AND ip_hash <> 'seed') AS posts,
      (SELECT COUNT(DISTINCT client_id)::int FROM reports WHERE hidden = 0 AND created_at >= $2 AND ip_hash <> 'seed') AS posters`, [sinceDay, sinceMs]),
    q<{ views: number; posts: number }>(`SELECT
      (SELECT COALESCE(SUM(views), 0)::int FROM event_views WHERE day >= $1 AND day < $2) AS views,
      (SELECT COUNT(*)::int FROM reports WHERE hidden = 0 AND created_at >= $3 AND created_at < $4 AND ip_hash <> 'seed') AS posts`, [prevDay, sinceDay, prevMs, sinceMs]),
    q<{ day: string; views: number; visitors: number; posts: number }>(`SELECT d.day,
        COALESCE((SELECT SUM(views) FROM event_views v WHERE v.day = d.day), 0)::int AS views,
        COALESCE((SELECT SUM(visitors) FROM event_views v WHERE v.day = d.day), 0)::int AS visitors,
        (SELECT COUNT(*) FROM reports r WHERE r.hidden = 0 AND r.ip_hash <> 'seed'
          AND r.created_at >= extract(epoch FROM (d.day || 'T00:00:00+09:00')::timestamptz) * 1000
          AND r.created_at < extract(epoch FROM (d.day || 'T00:00:00+09:00')::timestamptz) * 1000 + 86400000)::int AS posts
      FROM (SELECT to_char(generate_series($1::date, $2::date, '1 day'), 'YYYY-MM-DD') AS day) d ORDER BY d.day DESC`, [sinceDay, today]),
    // 人気のイベント：開催中／これから／終わった（過去）に分けて、閲覧の多い順に10件ずつ（運営者の依頼 2026-12）
    q<{ id: number; name: string; start_date: string; end_date: string; views: number; visitors: number; posts: number; total: number }>(`SELECT e.id, e.name, e.start_date, e.end_date,
        COALESCE(SUM(v.views), 0)::int AS views, COALESCE(SUM(v.visitors), 0)::int AS visitors,
        (SELECT COUNT(*) FROM reports r WHERE r.event_id = e.id AND r.hidden = 0 AND r.created_at >= $2 AND r.ip_hash <> 'seed')::int AS posts,
        (COUNT(*) OVER ())::int AS total
      FROM events e LEFT JOIN event_views v ON v.event_id = e.id AND v.day >= $1
      WHERE e.is_sample = 0 AND e.published = 1 AND ${folder.key === 'now' ? 'e.start_date <= $3 AND e.end_date >= $3' : folder.key === 'soon' ? 'e.start_date > $3' : 'e.end_date < $3'}
      GROUP BY e.id ORDER BY views DESC, visitors DESC, e.start_date ${folder.key === 'past' ? 'DESC' : 'ASC'}, e.id LIMIT ${PER_PAGE} OFFSET $4`, [sinceDay, sinceMs, today, (pageNo - 1) * PER_PAGE]),
    q<{ query: string; n: number }>(`SELECT query, SUM(searches)::int AS n FROM search_queries WHERE day >= $1 GROUP BY query ORDER BY n DESC LIMIT 10`, [sinceDay]),
    q<{ query: string; n: number }>(`SELECT query, SUM(zero_results)::int AS n FROM search_queries WHERE day >= $1 GROUP BY query HAVING SUM(zero_results) > 0 ORDER BY n DESC LIMIT 10`, [sinceDay]),
    q<{ clicks: number; visits: number }>(`SELECT COUNT(*) FILTER (WHERE action = 'click')::int AS clicks, COUNT(*) FILTER (WHERE action = 'visit')::int AS visits
      FROM share_events WHERE created_at >= $1`, [sinceMs]),
    q<{ n: number }>(`SELECT COUNT(*)::int AS n FROM inquiries WHERE created_at >= $1`, [sinceMs]),
    // どこから来たか（今週と前の週）
    q<{ src: string; now: number; before: number }>(`SELECT src, COALESCE(SUM(views) FILTER (WHERE day >= $1), 0)::int AS now,
        COALESCE(SUM(views) FILTER (WHERE day < $1), 0)::int AS before FROM view_sources WHERE day >= $2 GROUP BY src`, [sinceDay, prevDay]),
    // 今日やること①：見られているのに情報が薄い（これから・開催中。臨時・仮設の公式の案内が無い／あっても位置が未確認だけ）
    q<{ id: number; name: string; start_date: string; views: number; temps: number; placed: number }>(`SELECT e.id, e.name, e.start_date,
        (SELECT COALESCE(SUM(v.views), 0) FROM event_views v WHERE v.event_id = e.id AND v.day >= $1)::int AS views,
        COUNT(s.id)::int AS temps, COUNT(s.id) FILTER (WHERE s.generic = 0 AND (s.lat <> 0 OR s.lng <> 0))::int AS placed
      FROM events e LEFT JOIN spots s ON s.event_id = e.id AND s.source = 'official_temp' AND s.note NOT LIKE '%常設%'
      WHERE e.published = 1 AND e.is_sample = 0 AND e.end_date >= $2
      GROUP BY e.id HAVING COUNT(s.id) FILTER (WHERE s.generic = 0 AND (s.lat <> 0 OR s.lng <> 0)) = 0
        AND (SELECT COALESCE(SUM(v.views), 0) FROM event_views v WHERE v.event_id = e.id AND v.day >= $1) >= 3
      ORDER BY views DESC LIMIT 5`, [sinceDay, today]),
    // 今日やること②：開催中で今日見られているのに、今日の投稿が0
    q<{ id: number; name: string; slug: string; hashtags: string | null; views: number }>(`SELECT e.id, e.name, e.slug, e.hashtags, v.views
      FROM events e JOIN event_views v ON v.event_id = e.id AND v.day = $1
      WHERE e.published = 1 AND e.is_sample = 0 AND e.start_date <= $1 AND e.end_date >= $1 AND v.views >= 3
        AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.event_id = e.id AND r.hidden = 0 AND r.created_at >= $2)
      ORDER BY v.views DESC LIMIT 5`, [today, Date.parse(`${today}T00:00:00+09:00`)]),
    // 今日やること③：急に見られ始めた（今日の閲覧が10以上で、前の3日の平均の3倍以上）
    q<{ id: number; name: string; views: number; avg: number }>(`SELECT e.id, e.name, t.views,
        COALESCE((SELECT SUM(p.views) FROM event_views p WHERE p.event_id = e.id AND p.day >= $2 AND p.day < $1), 0)::float / 3 AS avg
      FROM events e JOIN event_views t ON t.event_id = e.id AND t.day = $1
      WHERE e.published = 1 AND e.is_sample = 0 AND t.views >= 10
      ORDER BY t.views DESC LIMIT 30`, [today, addDays(today, -3)]),
    q<{ query: string; at: number; found: number }>(`SELECT query, at, found FROM search_lookups WHERE at >= $1`, [prevMs]),
  ]);
  const rising = rise.filter((r) => r.views >= 3 * Math.max(1, r.avg)).slice(0, 5);
  const looked = new Map(lookups.map((l) => [l.query, l]));
  const SITE = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.evenow.jp';
  const askText = (r: { name: string; slug: string; hashtags: string | null }) =>
    `#イベナウ ${eventTag(r) ?? ''}\n${r.name}の駐車場・トイレの混み具合を、参加者どうしで知らせ合いませんか？ ワンタップ・登録不要です\n${SITE}/events/${r.slug}?ref=x`;
  const diff = (now: number, before: number) => (before ? `${now >= before ? '+' : ''}${Math.round(((now - before) / before) * 100)}%` : '');
  const Stat = ({ label, value, sub }: { label: string; value: number; sub?: string }) => (
    <div><div className="muted small">{label}</div><div style={{ fontSize: 26, fontWeight: 800 }}>{value.toLocaleString()}</div>{sub && <div className="muted small">{sub}</div>}</div>
  );

  const staff = (await cookies()).get(STAFF_COOKIE)?.value === '1';
  return (
    <>
      <div className="section-head">
        <h1 className="admin-title" style={{ margin: 0 }}>アナリティクス（直近{period.days}日）</h1>
      </div>
      <form action={toggleStaffDevice} className="small" style={{ margin: '0 0 8px', padding: '8px 12px', borderRadius: 10, background: staff ? '#f0fdf4' : '#fffbeb', border: '1px solid #e2e8f0' }}>
        <input type="hidden" name="on" value={staff ? '0' : '1'} />
        {staff ? '✅ この端末の閲覧は数えていません（運営者の端末）。' : '⚠️ この端末の閲覧は数えられています。'}
        <button className="linklike" style={{ marginLeft: 8 }}>{staff ? '数えるように戻す' : 'この端末の閲覧を数えない'}</button>
        <span className="muted">（スマホなど、ふだん見る端末ごとに一度押してください。管理画面にログインした端末は自動で数えません）</span>
      </form>
      <p className="muted small" style={{ marginTop: 0 }}>
        EVENOW が自分で記録している数字です（検索ロボット・運営者の端末・確認用の自動テストの閲覧は数えません）。Google 検索での表示回数・クリック数は
        <a href="https://search.google.com/search-console" target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'underline' }}>Google Search Console</a> で確認できます。
      </p>

      <div className="panel" style={{ marginTop: 0, border: '2px solid var(--brand)' }}>
        <h2 style={{ marginTop: 0 }}>✅ 今日やること</h2>
        {!thin.length && !quiet.length && !rising.length && <div className="muted small">いまはありません。</div>}
        {thin.length > 0 && <div style={{ marginBottom: 12 }}>
          <b className="small">① 見られているのに情報が薄い → ガイドマップの読み込み・手で補う</b>
          <ul className="small" style={{ margin: '4px 0 0', paddingLeft: 18 }}>{thin.map((r) => <li key={r.id}>
            <Link href={`/admin/events/${r.id}`} style={{ color: 'var(--brand)', fontWeight: 700 }}>{r.name}</Link>（{r.start_date.slice(5).replace('-', '/')}〜・今週 {r.views}回）
            <span className="muted"> {r.temps ? `臨時・仮設 ${r.temps}件はどれも地図の位置が未確認` : '臨時駐車場・仮設トイレの公式の案内なし'}</span></li>)}</ul>
        </div>}
        {quiet.length > 0 && <div style={{ marginBottom: 12 }}>
          <b className="small">② 開催中で見られているのに、今日の投稿が0 → X で呼びかける（0円）</b>
          <ul className="small" style={{ margin: '4px 0 0', paddingLeft: 18 }}>{quiet.map((r) => <li key={r.id}>
            <Link href={`/admin/events/${r.id}`} style={{ color: 'var(--brand)', fontWeight: 700 }}>{r.name}</Link>（今日 {r.views}回）
            <a href={`https://x.com/intent/post?text=${encodeURIComponent(askText(r))}`} target="_blank" rel="noopener noreferrer" style={{ marginLeft: 8, textDecoration: 'underline' }}>X で呼びかける</a></li>)}</ul>
        </div>}
        {rising.length > 0 && <div>
          <b className="small">③ 急に見られ始めた → X の下書き・Google への登録のお願いに</b>
          <ul className="small" style={{ margin: '4px 0 0', paddingLeft: 18 }}>{rising.map((r) => <li key={r.id}>
            <Link href={`/admin/events/${r.id}`} style={{ color: 'var(--brand)', fontWeight: 700 }}>{r.name}</Link>（今日 {r.views}回・前の3日は1日平均 {Math.round(r.avg)}回）</li>)}</ul>
        </div>}
        <div className="muted small" style={{ marginTop: 8 }}>④ 探されたのに載っていない言葉は、下の一覧の「探して掲載」から。</div>
      </div>

      <div className="panel" style={{ display: 'flex', gap: 28, flexWrap: 'wrap', marginTop: 0 }}>
        <Stat label="閲覧数（ページが開かれた回数）" value={sum.views} sub={diff(sum.views, prev.views) && `前の週より ${diff(sum.views, prev.views)}`} />
        <Stat label="見た人の数（同じ人は1日1回だけ）" value={sum.visitors} />
        <Stat label="現地の投稿" value={sum.posts} sub={diff(sum.posts, prev.posts) && `前の週より ${diff(sum.posts, prev.posts)}`} />
        <Stat label="投稿した人（端末）" value={sum.posters} />
        <Stat label="共有ボタン" value={share.clicks} sub={`共有リンクからの訪問 ${share.visits}`} />
        <Stat label="問い合わせ・申請" value={inq.n} />
      </div>

      <p className="muted small" style={{ margin: '-4px 0 12px' }}>
        <b>閲覧数</b>＝イベントのページが開かれた回数（同じ人が3回開けば3）。<b>見た人の数</b>＝何人が見たか（同じ人は1日に何回開いても1。日が変われば別に数える）。
      </p>

      <div className="panel">
        <h2>どこから来たか（閲覧数）</h2>
        {(() => {
          const LABEL: Record<string, string> = { search: 'Google などの検索', x: 'X', line: 'LINE', share: '共有リンク（コピーなど）', qr: 'ポスターのQRコード', insta: 'インスタ', sns: 'ほかのSNS', internal: 'イベナウの中（トップ・検索）', direct: '直接（ブックマーク・アプリ内など）', other: 'ほかのサイト' };
          const total = sources.reduce((a, r) => a + r.now, 0);
          if (!total) return <div className="muted small">まだありません（2026-12 から数え始めました）</div>;
          return <div className="table-wrap"><table className="table">
            <thead><tr><th>来たところ</th><th>今週</th><th>割合</th><th>前の週</th></tr></thead>
            <tbody>{[...sources].sort((a, b) => b.now - a.now).map((r) => <tr key={r.src}>
              <td>{LABEL[r.src] ?? r.src}</td><td>{r.now}</td><td>{Math.round((r.now / total) * 100)}%</td><td className="muted">{r.before}</td></tr>)}</tbody>
          </table></div>;
        })()}
        <div className="muted small" style={{ marginTop: 6 }}>件数だけを数えています（どのページ・だれから来たかは記録しません）。アプリ内のブラウザなどは「直接」になることがあります。</div>
      </div>

      <div className="panel">
        <h2>人気のイベント（閲覧数の多い順）</h2>
        <div className="small" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '0 0 10px' }}>
          {FOLDERS.map((x) => (
            <Link key={x.key} href={`/admin/analytics?f=${x.key}`} className="pill"
              style={{ padding: '4px 12px', borderRadius: 999, border: '1px solid #cbd5e1', fontWeight: x.key === folder.key ? 800 : 500, background: x.key === folder.key ? '#eef2ff' : '#fff' }}>{x.key === 'past' ? '📁 ' : ''}{x.label}</Link>
          ))}
        </div>
        <div className="table-wrap"><table className="table">
          <thead><tr><th>#</th><th>イベント</th><th>日程</th><th>閲覧数</th><th>見た人の数</th><th>投稿</th></tr></thead>
          <tbody>
            {top.length === 0 && <tr><td colSpan={6} className="muted">{folder.key === 'now' ? 'いま開催中のイベントはありません' : 'ありません'}</td></tr>}
            {top.map((r, i) => <tr key={r.id}>
              <td className="muted small">{(pageNo - 1) * PER_PAGE + i + 1}</td>
              <td><Link href={`/admin/events/${r.id}`} style={{ color: 'var(--brand)', fontWeight: 700 }}>{r.name}</Link></td>
              <td className="small">{r.start_date.slice(5).replace('-', '/')}{r.end_date !== r.start_date ? `〜${r.end_date.slice(5).replace('-', '/')}` : ''}</td>
              <td>{r.views}</td><td>{r.visitors}</td><td>{r.posts}</td></tr>)}
          </tbody>
        </table></div>
        {(() => {
          const total = top[0]?.total ?? 0, pages = Math.max(1, Math.ceil(total / PER_PAGE));
          if (pages <= 1) return total ? <div className="muted small" style={{ marginTop: 6 }}>全{total}件</div> : null;
          const href = (n: number) => `/admin/analytics?f=${folder.key}&page=${n}`;
          return (
            <div className="small" style={{ display: 'flex', gap: 12, alignItems: 'center', marginTop: 8 }}>
              {pageNo > 1 ? <Link href={href(pageNo - 1)} style={{ textDecoration: 'underline' }}>← 前の10件</Link> : <span className="muted">← 前の10件</span>}
              <span className="muted">{pageNo} / {pages}ページ（全{total}件）</span>
              {pageNo < pages ? <Link href={href(pageNo + 1)} style={{ textDecoration: 'underline' }}>次の10件 →</Link> : <span className="muted">次の10件 →</span>}
            </div>
          );
        })()}
        <div className="muted small" style={{ marginTop: 6 }}>数字は直近{period.days}日の分です。</div>
      </div>

      <div className="panel" style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
        <div>
          <h2 style={{ marginTop: 0 }}>よく検索された言葉</h2>
          {words.length === 0 ? <div className="muted small">まだありません</div> : <ol className="small" style={{ margin: 0, paddingLeft: 18 }}>{words.map((w) => <li key={w.query}>{w.query}（{w.n}回）</li>)}</ol>}
        </div>
        <div>
          <h2 style={{ marginTop: 0 }}>探されたのに載っていない言葉</h2>
          {zero.length === 0 ? <div className="muted small">ありません</div> : <ol className="small" style={{ margin: 0, paddingLeft: 18 }}>{zero.map((w) => {
            const l = looked.get(w.query);
            return <li key={w.query} style={{ marginBottom: 4 }}>{w.query}（{w.n}回）
              {l ? <span className="muted">　{l.found < 0 ? '対象外の種類' : l.found ? `探し済み・公式ページ${l.found}件 → 自動収集へ` : '探し済み・見つからず'}</span>
                : <form action={lookupQuery} style={{ display: 'inline', marginLeft: 8 }}><input type="hidden" name="query" value={w.query} /><button className="linklike">探して掲載（約5円）</button></form>}</li>;
          })}</ol>}
          <div className="muted small" style={{ marginTop: 6 }}>→ 「探して掲載」で AI が公式サイトを探し、見つかれば自動収集から掲載されます（ふだんの掲載の決まりどおり）。詳しくは <Link href="/admin/searches" style={{ textDecoration: 'underline' }}>検索ワード</Link></div>
        </div>
      </div>

      <div className="panel">
        <h2>日ごとの推移</h2>
        <div className="table-wrap"><table className="table">
          <thead><tr><th>日付</th><th>閲覧数</th><th>見た人の数</th><th>投稿</th></tr></thead>
          <tbody>{daily.map((d) => <tr key={d.day}><td className="small">{d.day.slice(5).replace('-', '/')}</td><td>{d.views}</td><td>{d.visitors}</td><td>{d.posts}</td></tr>)}</tbody>
        </table></div>
      </div>
      <p className="muted small">イベントごとの詳しい数字は <Link href="/admin/events" style={{ textDecoration: 'underline' }}>イベント一覧</Link>、SNSの数字は <Link href="/admin/sns" style={{ textDecoration: 'underline' }}>SNS・シェア</Link> にあります。</p>
    </>
  );
}
