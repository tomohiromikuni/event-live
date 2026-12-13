import Link from 'next/link';
import { one, q } from '@/lib/db';
import { addDays, todayJST } from '@/lib/dates';
import { pendingCounts } from '@/lib/admin-data';
import { collectProblems } from '@/lib/collectHealth';
import { getSetting } from '@/lib/collect/run';
import { APP_VERSION } from '@/lib/version';
import { sweepStatus } from '@/lib/collect/sweep';
import { tickText } from '@/lib/tickText';

export const dynamic = 'force-dynamic';

/** 時刻（日本時間「10:15」・今日でなければ「12/12 10:15」） */
function hm(ms: number) {
  const d = new Date(ms + 9 * 3600e3), z = (x: number) => String(x).padStart(2, '0');
  const t = `${z(d.getUTCHours())}:${z(d.getUTCMinutes())}`;
  return d.toISOString().slice(0, 10) === todayJST() ? t : `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${t}`;
}
function ago(ms: number) {
  const m = Math.floor((Date.now() - ms) / 60000);
  return m < 1 ? 'たった今' : m < 60 ? `${m}分前` : m < 1440 ? `${Math.floor(m / 60)}時間前` : `${Math.floor(m / 1440)}日前`;
}

/**
 * スマホ用の管理ページ（運営者の依頼 2026-12）：見るだけ。今日の閲覧数・投稿数・自動収集が止まっていないか・問い合わせの未対応。
 * スマホで /admin を開くとここへ。操作はパソコン版で。
 */
export default async function AdminMobile() {
  const today = todayJST(), weekAgo = addDays(today, -7);
  const todayMs = Date.parse(`${today}T00:00:00+09:00`);
  const [v, vPrev, posts, fresh, counts, problems] = await Promise.all([
    one<{ views: number; visitors: number }>('SELECT COALESCE(SUM(views), 0)::int AS views, COALESCE(SUM(visitors), 0)::int AS visitors FROM event_views WHERE day = $1', [today]),
    one<{ views: number }>('SELECT COALESCE(SUM(views), 0)::int AS views FROM event_views WHERE day = $1', [weekAgo]),
    one<{ n: number; last: number | null }>("SELECT COUNT(*)::int AS n, MAX(created_at) AS last FROM reports WHERE hidden = 0 AND ip_hash <> 'seed' AND created_at >= $1", [todayMs]),
    one<{ n: number; pub: number; last: string | null }>(`SELECT COUNT(*) FILTER (WHERE created_at >= $1)::int AS n, COUNT(*) FILTER (WHERE created_at >= $1 AND published = 1)::int AS pub,
      MAX(created_at)::text AS last FROM events WHERE is_sample = 0`, [todayMs]),
    pendingCounts(),
    collectProblems().catch(() => [] as string[]),
  ]);
  // タップで開く内わけ（0のものは出さない）
  const [viewList, postList] = await Promise.all([
    q<{ slug: string; name: string; n: number; m: number }>(`SELECT e.slug, e.name, v.views AS n, v.visitors AS m FROM event_views v JOIN events e ON e.id = v.event_id
      WHERE v.day = $1 AND v.views > 0 ORDER BY v.views DESC, v.visitors DESC LIMIT 30`, [today]),
    q<{ slug: string; name: string; n: number; last: number }>(`SELECT e.slug, e.name, COUNT(*)::int AS n, MAX(r.created_at) AS last FROM reports r JOIN events e ON e.id = r.event_id
      WHERE r.hidden = 0 AND r.ip_hash <> 'seed' AND r.created_at >= $1 GROUP BY e.id ORDER BY n DESC, last DESC LIMIT 30`, [todayMs]),
  ]);
  // 定期実行が止まっていないか（自動収集・名簿・AIで探すのどれかが3時間以上動いていない）
  const jobs: [string, string][] = [['collect', '自動収集'], ['portal', 'まとめサイトの名簿'], ['discover', 'AIで探す']];
  for (const [k, label] of jobs) {
    const t = Number(await getSetting(`tick_last_${k}`, '0')) || 0;
    if (!t || Date.now() - t > 3 * 3600e3) problems.push(`「${label}」が${t ? `${ago(t)}から` : 'ずっと'}動いていません`);
  }
  const lastNew = fresh?.last ? Number(fresh.last) : 0;
  if (lastNew && Date.now() - lastNew > 2 * 86400e3) problems.push(`${Math.floor((Date.now() - lastNew) / 86400e3)}日間、新しいイベントが入っていません`);
  const ok = problems.length === 0;
  // いま何をしているか（止まって見えても進んでいることがある）
  const sw = await sweepStatus().catch(() => null);
  const lastCollect = tickText('collect', await getSetting('tick_msg_collect', '')).text;
  const lastCollectAt = Number(await getSetting('tick_last_collect', '0')) || 0;
  const diff = vPrev?.views ? Math.round(((v?.views ?? 0) / vPrev.views - 1) * 100) : null;

  return (
    <div className="admin-m">
      <header className="am-head"><strong>イベナウ！ 今日</strong><span>v{APP_VERSION}・{hm(Date.now())} 時点</span></header>

      <section className="am-card">
        <details className="am-more">
          <summary>
            <div className="am-row"><span>👀 閲覧数</span><b>{(v?.views ?? 0).toLocaleString('ja-JP')}</b></div>
            <p className="am-sub">見た人 {(v?.visitors ?? 0).toLocaleString('ja-JP')}人
              {vPrev?.views ? `・先週の同じ曜日（1日分）${vPrev.views.toLocaleString('ja-JP')}${diff !== null ? `（${diff >= 0 ? '+' : ''}${diff}%）` : ''}` : ''}
              {viewList.length > 0 && <span className="am-hint">▼ どこが見られた？（タップ）</span>}</p>
          </summary>
          {viewList.length > 0 && <ol className="am-items">{viewList.map((r) => (
            <li key={r.slug}><a href={`/events/${r.slug}`} target="_blank" rel="noopener">{r.name}</a><b>{r.n}<small>回・{r.m}人</small></b></li>
          ))}</ol>}
        </details>
        <details className="am-more">
          <summary>
            <div className="am-row"><span>✍️ 投稿数</span><b>{posts?.n ?? 0}<small>件</small></b></div>
            <p className="am-sub">{posts?.last ? `最後の投稿 ${ago(Number(posts.last))}` : '今日の投稿はまだありません'}
              {postList.length > 0 && <span className="am-hint">▼ どこに投稿された？（タップ）</span>}</p>
          </summary>
          {postList.length > 0 && <ol className="am-items">{postList.map((r) => (
            <li key={r.slug}><a href={`/events/${r.slug}`} target="_blank" rel="noopener">{r.name}</a><b>{r.n}<small>件・{ago(Number(r.last))}</small></b></li>
          ))}</ol>}
        </details>
      </section>

      <section className={`am-card ${ok ? 'am-ok' : 'am-ng'}`}>
        <div className="am-row"><span>{ok ? '🟢 自動収集：動いています' : '🔴 自動収集：止まっています'}</span></div>
        <p className="am-sub">今日の新規 {fresh?.n ?? 0}件{fresh?.n ? `（公開 ${fresh.pub}件）` : ''}・最後に取得 {lastNew ? hm(lastNew) : 'なし'}</p>
        {!ok && <ul className="am-list">{problems.map((p) => <li key={p}>{p}</li>)}</ul>}
        {sw?.pending && <p className="am-sub">⏳ まとめ探し：AI が公式サイトを探しています（結果待ち・数時間〜1日）</p>}
        {sw && sw.new > 0 && <p className="am-sub">📄 読み取り待ちのページ {sw.new}件（15分ごとに少しずつ読みます）</p>}
        {lastCollectAt > 0 && <p className="am-sub am-last">最後の自動収集（{hm(lastCollectAt)}）：{lastCollect.length > 120 ? `${lastCollect.slice(0, 120)}…` : lastCollect}</p>}
        {!ok && <a href="/admin/m/pc?to=/admin/collect" className="am-link">収集状況を開く（パソコン版）→</a>}
      </section>

      <section className="am-card">
        <a href="/admin/m/inbox" className="am-row am-tap"><span>✉️ 問い合わせ 未対応</span><b className={counts.inquiries ? 'am-alert' : ''}>{counts.inquiries}<small>件</small> →</b></a>
        <a href="/admin/m/inbox?k=removal" className="am-row am-tap"><span>🗑 削除依頼 未対応</span><b className={counts.removals ? 'am-alert' : ''}>{counts.removals}<small>件</small> →</b></a>
      </section>

      <p className="am-foot"><Link href="/admin/m">↻ 更新</Link>　<a href="/admin/m/pc">パソコン版を開く</a></p>
    </div>
  );
}
