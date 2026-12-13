import Link from 'next/link';
import { q } from '@/lib/db';
import { todayJST } from '@/lib/dates';
import { BubbleMark } from '@/components/Logo';

export const dynamic = 'force-dynamic';

/** スマホ：今日どのイベントが見られたか（運営者の依頼 2026-12：別ページでまとめて）。0回のものは出さない */
export default async function MobileViews() {
  const today = todayJST();
  const rows = await q<{ slug: string; name: string; n: number; m: number }>(`SELECT e.slug, e.name, v.views AS n, v.visitors AS m FROM event_views v JOIN events e ON e.id = v.event_id
    WHERE v.day = $1 AND v.views > 0 ORDER BY v.views DESC, v.visitors DESC LIMIT 100`, [today]);
  const total = rows.reduce((s, r) => s + r.n, 0);
  return (
    <div className="admin-m">
      <header className="am-head"><a href="/" className="am-logo"><BubbleMark size={30} />イベナウ！</a><Link href="/admin/m" className="am-back">‹ 戻る</Link></header>
      <h1 className="am-h1">👀 今日どこが見られた？</h1>
      <p className="am-sub">合計 {total}回・{rows.length}イベント（多い順・0回は出しません）</p>
      {rows.length === 0 ? <p className="am-card">今日はまだ見られていません</p> : (
        <ol className="am-items am-rank">{rows.map((r, i) => (
          <li key={r.slug}><a href={`/events/${r.slug}`} target="_blank" rel="noopener">
            <span className="am-iname"><em>{i + 1}</em>{r.name}</span>
            <span className="am-inum">{r.n}回・{r.m}人<i>ページへ ›</i></span>
          </a></li>
        ))}</ol>
      )}
    </div>
  );
}
