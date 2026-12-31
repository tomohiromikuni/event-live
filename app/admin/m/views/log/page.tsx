import { requireAdmin } from '@/lib/admin';
import { viewDays } from '@/lib/viewLog';
import { SRC } from '@/lib/viewSrc';
import MHead from '../../MHead';

export const dynamic = 'force-dynamic';

const num = (n: number) => n.toLocaleString('ja-JP');
const label = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('ja-JP', { timeZone: 'UTC', month: 'numeric', day: 'numeric', weekday: 'short' });

/** これまでの閲覧の記録（運営者の依頼 2026-12-31）：月ごとの合計と、日ごとの数字。消さずに残す */
export default async function ViewLog() {
  await requireAdmin();
  const days = await viewDays(), total = days.reduce((s, d) => s + d.views, 0), best = Math.max(1, ...days.map((d) => d.views));
  const months = new Map<string, typeof days>();
  for (const d of days) (months.get(d.day.slice(0, 7)) ?? months.set(d.day.slice(0, 7), []).get(d.day.slice(0, 7))!).push(d);
  return (
    <div className="admin-m">
      <MHead back="/admin/m/views" />
      <h1 className="am-h1">📚 閲覧の記録</h1>
      <p className="am-sub">これまでの合計 <b>{num(total)}回</b>（{days.length}日分）。消さずに残します。</p>
      <p className="am-want-k"><a href="/admin/m/views/csv?t=day" download>⬇️ 日ごとを保存</a><a href="/admin/m/views/csv?t=event" download>⬇️ イベントごとを保存</a></p>
      <p className="am-sub">Excel などで開けるファイル（CSV）です。</p>
      {[...months].map(([m, list]) => (
        <section key={m} className="am-card">
          <p className="am-label">{Number(m.slice(0, 4))}年{Number(m.slice(5))}月<small>{num(list.reduce((s, d) => s + d.views, 0))}回</small></p>
          <div className="am-vlog">{list.map((d) => {
            const top = Object.entries(d.src).sort((a, b) => b[1] - a[1]).slice(0, 2);
            return (
              <a key={d.day} href={`/admin/m/views?d=${d.day}`}>
                <span>{label(d.day)}</span><b>{num(d.views)}回 ›</b>
                <i style={{ width: `${Math.max(3, (d.views / best) * 100)}%` }} />
                <small>{[d.people !== null && `見た人 ${num(d.people)}人`, `投稿 ${num(d.posts)}件`, ...top.map(([k, n]) => `${SRC[k]?.[1].replace(/（.*/, '') ?? k} ${num(n)}`)].filter(Boolean).join('・')}</small>
              </a>
            );
          })}</div>
        </section>
      ))}
      <p className="am-sub">「どこから来たか」は12/31より前は14日で消していたため、古い日は出ません。「見た人」（同じ人は1日1回）も12月末からの記録です。</p>
    </div>
  );
}
