import Link from 'next/link';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { q } from '@/lib/db';
import { addDays, fmtRange, isEnded, todayJST } from '@/lib/dates';
import { pendingCounts } from '@/lib/admin-data';
import IndexRequests from './IndexRequests';
import Pager, { PER_PAGE, pageOf } from './Pager';

type Row = { id: number; slug: string; name: string; start_date: string; end_date: string; prefecture: string; status: string;
  is_sample: number; published: number; auto_published: number; genre: string; spots: number; flags: number;
  views: number; visitors: number; posts: number; created_at: string };

/** 集計期間 */
const PERIODS = [
  { key: 'today', label: '今日', days: 1 },
  { key: '7', label: '7日', days: 7 },
  { key: '30', label: '30日', days: 30 },
  { key: 'all', label: '全期間', days: 0 },
] as const;
/** 並べ替え */
const SORTS = {
  date: 'e.start_date DESC, e.id DESC',
  views: 'views DESC, visitors DESC, e.start_date DESC',
  posts: 'posts DESC, views DESC, e.start_date DESC',
} as const;
type SP = { q?: string; reset?: string; p?: string; s?: string; n?: string; pg?: string };

/** 取得した時刻（日本時間「12/12 09:15」） */
const fmtAt = (ms: number) => {
  const d = new Date(ms + 9 * 3600e3);
  const z = (x: number) => String(x).padStart(2, '0');
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${z(d.getUTCHours())}:${z(d.getUTCMinutes())}`;
};

export default async function AdminEvents({ searchParams }: { searchParams: Promise<SP> }) {
  // スマホで開いたら、見るだけのスマホ用ページへ（「パソコン版を開く」を押した端末は1日そのまま）
  const ua = (await headers()).get('user-agent') ?? '';
  if (/iPhone|iPod|Android.+Mobile/.test(ua) && !(await cookies()).get('evenow_pc')) redirect('/admin/m');
  const sp = await searchParams;
  const kw = sp.q ?? '';
  const period = PERIODS.find((x) => x.key === sp.p) ?? PERIODS[1];
  const sort = (sp.s && sp.s in SORTS ? sp.s : 'date') as keyof typeof SORTS;
  // 期間の始まり（日本時間の0時）。全期間は制限なし
  const sinceDay = period.days ? addDays(todayJST(), -(period.days - 1)) : '0000-00-00';
  const sinceMs = period.days ? Date.parse(`${sinceDay}T00:00:00+09:00`) : 0;
  // 今日（日本時間の0時から）新しく取得したイベントだけ（運営者の依頼 2026-12：自動収集が動いているか分かるように）
  const todayMs = Date.parse(`${todayJST()}T00:00:00+09:00`);
  const onlyNew = sp.n === 'today';
  const pg = pageOf(sp.pg);

  const rows = await q<Row>(`SELECT e.id, e.slug, e.name, e.start_date, e.end_date, e.prefecture, e.status, e.is_sample, e.published, e.auto_published,
      g.name AS genre,
      (SELECT COUNT(*)::int FROM spots s WHERE s.event_id = e.id) AS spots,
      (SELECT COUNT(*)::int FROM report_flags f JOIN reports r ON r.id = f.report_id WHERE r.event_id = e.id AND f.resolved = 0) AS flags,
      COALESCE((SELECT SUM(v.views)::int FROM event_views v WHERE v.event_id = e.id AND v.day >= $2), 0) AS views,
      COALESCE((SELECT SUM(v.visitors)::int FROM event_views v WHERE v.event_id = e.id AND v.day >= $2), 0) AS visitors,
      (SELECT COUNT(*)::int FROM reports r WHERE r.event_id = e.id AND r.hidden = 0 AND r.created_at >= $3) AS posts,
      e.created_at
    FROM events e JOIN genres g ON g.id = e.genre_id WHERE e.name ILIKE $1 ${onlyNew ? 'AND e.created_at >= $4' : ''}
    ORDER BY ${onlyNew ? 'e.created_at DESC' : SORTS[sort]} LIMIT ${PER_PAGE} OFFSET ${(pg - 1) * PER_PAGE}`, onlyNew ? [`%${kw}%`, sinceDay, sinceMs, todayMs] : [`%${kw}%`, sinceDay, sinceMs]);
  const listTotal = (await q<{ n: number }>(`SELECT COUNT(*)::int AS n FROM events e WHERE e.name ILIKE $1 ${onlyNew ? 'AND e.created_at >= $2' : ''}`,
    onlyNew ? [`%${kw}%`, todayMs] : [`%${kw}%`]))[0]?.n ?? 0;

  // 今日の新規の件数と、いちばん新しい取得の時刻
  const fresh = await q<{ n: number; last: string | null; pub: number }>(`SELECT COUNT(*) FILTER (WHERE created_at >= $1)::int AS n,
      COUNT(*) FILTER (WHERE created_at >= $1 AND published = 1)::int AS pub,
      MAX(created_at)::text AS last FROM events WHERE is_sample = 0`, [todayMs]).then((r) => r[0]).catch(() => null);

  // 本当の件数（一覧は200件までしか出さないため・運営者の指摘 2026-12：「200件」で止まって見えていた）
  const counts = await q<{ n_all: number; pub: number; live: number }>(`SELECT COUNT(*)::int AS n_all,
      COUNT(*) FILTER (WHERE e.published = 1)::int AS pub,
      COUNT(*) FILTER (WHERE e.published = 1 AND e.end_date >= $2)::int AS live
    FROM events e WHERE e.name ILIKE $1 AND e.is_sample = 0`, [`%${kw}%`, todayJST()]).then((r) => r[0]).catch(() => null);
  // 期間の合計（ページ分けしても全イベントの合計を出す）
  const total = (await q<{ views: number; visitors: number; posts: number }>(`SELECT
      (SELECT COALESCE(SUM(v.views), 0)::int FROM event_views v JOIN events e ON e.id = v.event_id WHERE v.day >= $2 AND e.name ILIKE $1) AS views,
      (SELECT COALESCE(SUM(v.visitors), 0)::int FROM event_views v JOIN events e ON e.id = v.event_id WHERE v.day >= $2 AND e.name ILIKE $1) AS visitors,
      (SELECT COUNT(*)::int FROM reports r JOIN events e ON e.id = r.event_id WHERE r.hidden = 0 AND r.created_at >= $3 AND e.name ILIKE $1) AS posts`,
    [`%${kw}%`, sinceDay, sinceMs]))[0] ?? { views: 0, visitors: 0, posts: 0 };
  const pending = await pendingCounts();
  const todo = [
    pending.removals ? { href: '/admin/removals', label: `削除依頼 ${pending.removals}件` } : null,
    pending.inquiries ? { href: '/admin/inquiries', label: `問い合わせ ${pending.inquiries}件` } : null,
  ].filter((x): x is { href: string; label: string } => !!x);

  const link = (patch: Partial<SP>) => {
    const p = new URLSearchParams();
    const next = { q: kw || undefined, n: onlyNew ? 'today' : undefined, p: period.key === '7' ? undefined : period.key, s: sort === 'date' ? undefined : sort, pg: undefined, ...patch };
    for (const [k, v] of Object.entries(next)) if (v) p.set(k, v);
    const qs = p.toString();
    return qs ? `/admin?${qs}` : '/admin';
  };
  const sortHead = (key: keyof typeof SORTS, label: string, className?: string) => (
    <th className={className} aria-sort={sort === key ? 'descending' : undefined}>
      <Link href={link({ s: key === 'date' ? undefined : key })} className={`sort-link${sort === key ? ' on' : ''}`}>{label}{sort === key ? ' ↓' : ''}</Link>
    </th>
  );
  const fmt = (n: number) => n.toLocaleString('ja-JP');

  return (
    <>
      {todo.length > 0 && (
        <div className="admin-todo">
          <strong>未対応</strong>
          {todo.map((t, i) => <span key={t.label}>{i > 0 && <span className="sep">／</span>}<Link href={t.href}>{t.label}</Link></span>)}
        </div>
      )}
      <IndexRequests />
      <div className="admin-head">
        <h1>イベント <span className="muted">{counts ? `全${counts.n_all.toLocaleString('ja-JP')}件（公開中 ${counts.pub.toLocaleString('ja-JP')}件・うち開催中／これから ${counts.live.toLocaleString('ja-JP')}件）` : `${rows.length}件`}</span></h1>
        <form>
          <input className="input" name="q" defaultValue={kw} placeholder="イベント名で絞り込み" aria-label="イベント名で絞り込み" />
          {period.key !== '7' && <input type="hidden" name="p" value={period.key} />}
          {sort !== 'date' && <input type="hidden" name="s" value={sort} />}
          {onlyNew && <input type="hidden" name="n" value="today" />}
        </form>
        <div className="admin-head-actions">
          <Link className="btn ghost sm" href="/admin/collect">📡 収集状況</Link>
          <Link className="btn ghost sm" href="/admin/import">下書きを貼り付け</Link>
          <Link className="btn sm" href="/admin/events/new">＋ 新規登録</Link>
        </div>
      </div>

      {fresh && (
        <p className="admin-fresh">
          <span>🆕 今日の新規 <strong>{fresh.n}</strong>件{fresh.n ? `（公開 ${fresh.pub}件）` : ''}</span>
          <span className="muted small">最後に取得：{fresh.last ? fmtAt(Number(fresh.last)) : 'なし'}</span>
          {fresh.last && Date.now() - Number(fresh.last) > 2 * 86400e3 && (
            <span className="small" style={{ color: '#c92a2a', fontWeight: 700 }}>⚠️ {Math.floor((Date.now() - Number(fresh.last)) / 86400e3)}日間、新しいイベントが入っていません（AIの上限金額・自動収集の記録を確認）</span>
          )}
          <Link className="btn ghost sm" href="/admin/collect">収集状況を見る →</Link>
          <Link className={`btn sm${onlyNew ? '' : ' ghost'}`} href={link({ n: onlyNew ? undefined : 'today' })}>{onlyNew ? 'すべて表示に戻す' : '今日の新規だけ表示'}</Link>
        </p>
      )}

      <div className="admin-stats">
        <nav className="seg" aria-label="集計期間">
          {PERIODS.map((x) => (
            <Link key={x.key} href={link({ p: x.key === '7' ? undefined : x.key })} className={x.key === period.key ? 'on' : undefined}
              aria-current={x.key === period.key ? 'true' : undefined}>{x.label}</Link>
          ))}
        </nav>
        <span>閲覧 <strong>{fmt(total.views)}</strong></span>
        <span>見た人 <strong>{fmt(total.visitors)}</strong></span>
        <span>投稿 <strong>{fmt(total.posts)}</strong></span>
        <span className="muted small">（{period.days ? `${sinceDay.slice(5).replace('-', '/')}〜今日` : '記録開始から'}・管理者の閲覧と検索ロボットは除く）</span>
      </div>

      <Pager page={pg} total={listTotal} href={(n) => link({ pg: n > 1 ? String(n) : undefined })} />
      <div className="table-wrap">
        <table className="table events-table">
          <thead>
            <tr>
              <th>イベント</th>
              {sortHead('date', '開催日')}
              <th>状態</th><th>地域</th><th className="num">地点</th>
              {sortHead('views', '閲覧', 'num')}
              <th className="num">見た人</th>
              {sortHead('posts', '投稿', 'num')}
              <th />
            </tr>
          </thead>
          <tbody>
            {onlyNew && rows.length === 0 && <tr><td colSpan={9} className="muted">今日（0時から）新しく取得したイベントはまだありません。</td></tr>}
            {rows.map((r) => (
              <tr key={r.id}>
                <td>
                  <Link href={`/admin/events/${r.id}`} className="admin-name">{r.name}</Link>
                  {r.is_sample ? <span className="tag sample">サンプル</span> : null}
                  {r.auto_published ? <span className="tag" title="自動で集めて作ったイベント">{r.published ? '自動' : '自動・情報待ち'}</span> : null}
                  {isEnded(r.end_date) ? <span className="tag" title="公開ページでは「終了しました」の案内だけを表示しています">終了</span> : null}
                  {!r.published && <span className="tag">非公開</span>}
                  <div className="muted small">{r.genre}<span title="イベナウに取り込んだ時刻（日本時間）">・取得 {fmtAt(Number(r.created_at))}</span>
                    {Number(r.created_at) >= todayMs ? <span className="tag new">今日の新規</span> : null}</div>
                </td>
                <td style={{ whiteSpace: 'nowrap' }}>{fmtRange(r.start_date, r.end_date)}</td>
                <td>{{ scheduled: '開催予定', canceled: '中止', postponed: '延期' }[r.status]}</td>
                <td>{r.prefecture}</td>
                <td className="num">{r.spots}</td>
                <td className="num">{r.views ? <strong>{fmt(r.views)}</strong> : <span className="muted">0</span>}</td>
                <td className="num">{r.visitors ? fmt(r.visitors) : <span className="muted">0</span>}</td>
                <td className="num">{r.posts ? <Link href={`/admin/reports?event=${r.id}`}>{fmt(r.posts)}</Link> : <span className="muted">0</span>}</td>
                <td style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
                  <Link href={`/admin/events/${r.id}`}>編集</Link>{'　'}
                  <Link href={`/events/${r.slug}`} target="_blank">表示 ↗</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager page={pg} total={listTotal} href={(n) => link({ pg: n > 1 ? String(n) : undefined })} />
    </>
  );
}
