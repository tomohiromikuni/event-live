import { floorsToCheck } from '@/lib/venueFloor';
import FloorSwitch from './FloorSwitch';
import Link from 'next/link';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { one } from '@/lib/db';
import { todayJST } from '@/lib/dates';
import { pendingCounts } from '@/lib/admin-data';
import IndexRequests from './IndexRequests';
import NewYearMissing from './NewYearMissing';
import BigMissing from './BigMissing';

/** 時刻（日本時間「12/12 09:15」） */
const fmtAt = (ms: number) => {
  const d = new Date(ms + 9 * 3600e3), z = (x: number) => String(x).padStart(2, '0');
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${z(d.getUTCHours())}:${z(d.getUTCMinutes())}`;
};

/**
 * 管理画面のホーム＝今日やること（運営者の依頼 2026-12：入口のページに何もかも並んでいて見にくかった）。
 * 止まっているもの（上の帯・layout.tsx）→ 今日の数字 → 今日やること（未対応・X・Google 登録）の順。イベントの一覧は /admin/events。
 */
export default async function AdminHome() {
  // スマホで開いたら、見るだけのスマホ用ページへ（「パソコン版を開く」を押した端末は1日そのまま）
  const ua = (await headers()).get('user-agent') ?? '';
  if (/iPhone|iPod|Android.+Mobile/.test(ua) && !(await cookies()).get('evenow_pc')) redirect('/admin/m');

  const today = todayJST(), todayMs = Date.parse(`${today}T00:00:00+09:00`);
  const [v, posts, fresh, drafts, pending] = await Promise.all([
    one<{ views: number; visitors: number }>('SELECT COALESCE(SUM(views), 0)::int AS views, COALESCE(SUM(visitors), 0)::int AS visitors FROM event_views WHERE day = $1', [today]),
    one<{ n: number }>("SELECT COUNT(*)::int AS n FROM (SELECT event_id, ip_hash, hidden, created_at FROM reports UNION ALL SELECT event_id, ip_hash, hidden, created_at FROM goods_reports UNION ALL SELECT event_id, ip_hash, hidden, created_at FROM seat_views) r WHERE hidden = 0 AND ip_hash <> 'seed' AND created_at >= $1", [todayMs]),
    one<{ n: number; pub: number; last: string | null }>(`SELECT COUNT(*) FILTER (WHERE created_at >= $1)::int AS n, COUNT(*) FILTER (WHERE created_at >= $1 AND published = 1)::int AS pub,
      MAX(created_at)::text AS last FROM events WHERE is_sample = 0`, [todayMs]),
    one<{ n: number }>("SELECT COUNT(*)::int AS n FROM sns_posts WHERE status = 'draft'").catch(() => ({ n: 0 })),
    pendingCounts(),
  ]);
  const lastNew = fresh?.last ? Number(fresh.last) : 0;
  const stale = lastNew && Date.now() - lastNew > 2 * 86400e3;
  const fmt = (n: number) => n.toLocaleString('ja-JP');
  const todo = [
    { n: pending.inquiries, href: '/admin/inquiries', label: '問い合わせ（未対応）' },
    { n: pending.removals, href: '/admin/removals', label: '削除依頼（未対応）' },
    { n: drafts?.n ?? 0, href: '/admin/sns/x', label: 'X の投稿の下書き（ポストを押すだけ）' },
    { n: pending.candidates, href: '/admin/candidates', label: '確認が必要な候補' },
  ].filter((t) => t.n > 0);

  return (
    <>
      <h1 className="admin-title">ホーム <span className="muted small" style={{ fontWeight: 400 }}>{today.slice(5).replace('-', '/')}</span></h1>

      <div className="home-stats">
        <Link href="/admin/analytics" className="home-stat"><span>👀 今日の閲覧数</span><b>{fmt(v?.views ?? 0)}</b><small>見た人 {fmt(v?.visitors ?? 0)}人</small></Link>
        <Link href="/admin/reports" className="home-stat"><span>✍️ 今日の投稿</span><b>{fmt(posts?.n ?? 0)}</b><small>件</small></Link>
        <Link href="/admin/events?n=today" className={"home-stat"}><span>🆕 今日の新規イベント</span><b>{fmt(fresh?.n ?? 0)}</b>
          <small>{fresh?.n ? `公開 ${fresh.pub}件・` : ''}最後に取得 {lastNew ? fmtAt(lastNew) : 'なし'}{stale ? `（${Math.floor((Date.now() - lastNew) / 86400e3)}日間なし）` : ''}</small></Link>
        <Link href="/admin/collect" className="home-stat"><span>📡 収集状況</span><b className="small-b">見る →</b><small>定期実行の様子・今すぐ進める</small></Link>
      </div>

      <section className="panel">
        <h2>✅ 今日やること</h2>
        {todo.length === 0 ? <p className="muted small" style={{ margin: 0 }}>未対応・下書きはありません。</p> : (
          <ul className="home-todo">{todo.map((t) => <li key={t.href}><Link href={t.href}><b>{t.n}件</b>　{t.label} →</Link></li>)}</ul>
        )}
        {floorsToCheck().map((fl) => <p key={fl.key} style={{ margin: '8px 0 0' }}>🗺️ {fl.venue}の館内図：前の確認（{fl.checked}）から1年たちました。<a href={fl.guide} target="_blank" rel="noopener noreferrer">公式の案内 ↗</a> と変わっていないか確認してください。</p>)}
        <p className="muted small" style={{ marginBottom: 0 }}>見られているのに情報が薄いイベント・急に見られ始めたイベントは <Link href="/admin/analytics">アナリティクスの「今日やること」</Link> にあります。</p>
      </section>

      <IndexRequests />
      <BigMissing />
      <NewYearMissing />
      <FloorSwitch />
    </>
  );
}
