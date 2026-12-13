import Link from 'next/link';
import { q } from '@/lib/db';
import { todayJST } from '@/lib/dates';
import { BubbleMark } from '@/components/Logo';
import { manualLiveText } from '@/lib/sns/compose';
import { xIntent } from '@/lib/share';

export const dynamic = 'force-dynamic';

const hm = (ms: number) => new Date(Number(ms)).toLocaleTimeString('ja-JP', { timeZone: 'Asia/Tokyo', hour: '2-digit', minute: '2-digit' });

/**
 * スマホ：今日の投稿をイベントごとに。そのまま X にもっていける（運営者の依頼 2026-12）。
 * 文面は直近2時間の投稿から作る（地点ごとに最新1件・意見が割れている地点は出さない・「公式発表ではありません」）。X の投稿画面を開くだけで、自動では投稿しない（0円）。
 */
export default async function MobilePosts() {
  const todayMs = Date.parse(`${todayJST()}T00:00:00+09:00`);
  const evs = await q<{ id: number; slug: string; name: string; n: number; last: number }>(`SELECT e.id, e.slug, e.name, COUNT(*)::int AS n, MAX(r.created_at) AS last
    FROM reports r JOIN events e ON e.id = r.event_id WHERE r.hidden = 0 AND r.ip_hash <> 'seed' AND r.created_at >= $1
    GROUP BY e.id ORDER BY last DESC LIMIT 30`, [todayMs]);
  const list = await Promise.all(evs.map(async (e) => ({
    ...e,
    reps: await q<{ spot: string; label: string; created_at: number }>(`SELECT s.name AS spot, r.label, r.created_at FROM reports r JOIN spots s ON s.id = r.spot_id
      WHERE r.event_id = $1 AND r.hidden = 0 AND r.ip_hash <> 'seed' AND r.created_at >= $2 ORDER BY r.created_at DESC LIMIT 8`, [e.id, todayMs]),
    x: await manualLiveText(e.id).catch(() => null),
  })));
  return (
    <div className="admin-m">
      <header className="am-head"><a href="/" className="am-logo"><BubbleMark size={30} />イベナウ！</a><Link href="/admin/m" className="am-back">‹ 戻る</Link></header>
      <h1 className="am-h1">✍️ 今日の投稿</h1>
      <p className="am-sub">新しい順。「X で投稿する」を押すと、文面入りの X の投稿画面が開きます（0円）。</p>
      {list.length === 0 && <p className="am-card">今日の投稿はまだありません</p>}
      {list.map((e) => (
        <section key={e.id} className="am-card">
          <p className="am-iname">{e.name}</p>
          <p className="am-sub">{e.n}件・最後 {hm(e.last)}</p>
          <ul className="am-reps">{e.reps.map((r, i) => <li key={i}><span>{r.spot}</span><b>{r.label}</b><small>{hm(r.created_at)}</small></li>)}</ul>
          {e.x ? (<>
            <details className="am-xprev"><summary>X に出す文面を見る ▼</summary><p className="am-live-text">{e.x.text}</p></details>
            <a href={xIntent(e.x.text)} target="_blank" rel="noopener" className="am-btn am-btn-x">X で投稿する</a>
          </>) : <p className="am-sub">直近2時間の投稿が無いか、意見が割れているため X の文面は作りません</p>}
          <a href={`/events/${e.slug}`} target="_blank" rel="noopener" className="am-link">ページを開く ›</a>
        </section>
      ))}
    </div>
  );
}
