import Link from 'next/link';
import { requireAdmin } from '@/lib/admin';
import { addDays, todayJST } from '@/lib/dates';
import { liveList, md, wd } from '@/lib/liveList';

export const dynamic = 'force-dynamic';

/** パソコン版のライブ日程（運営者の依頼 2027-01-01）。中身はスマホの /admin/m/lives と同じ */
export default async function LivesPc({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  await requireAdmin();
  const sp = await searchParams, t = todayJST(), all = await liveList();
  const months = [...new Set(all.map((r) => r.day.slice(0, 7)))], m = months.includes(sp.m ?? '') ? sp.m! : '';
  const list = m ? all.filter((r) => r.day.startsWith(m)) : all;
  return (
    <>
      <h1 className="admin-title">🎤 ライブ日程 <span className="muted small" style={{ fontWeight: 400 }}>全{all.length}件・日付順</span></h1>
      <p className="lv-ms" style={{ marginBottom: 14 }}><a href="/admin/lives" className={m ? '' : 'on'}>すべて</a>{months.map((x) => <a key={x} href={`/admin/lives?m=${x}`} className={m === x ? 'on' : ''}>{Number(x.slice(5))}月<small>{all.filter((r) => r.day.startsWith(x)).length}</small></a>)}</p>
      <div className="table-wrap panel">
        <table className="table">
          <thead><tr><th>日付</th><th>ライブ</th><th>会場</th><th>開演</th><th>Google</th><th></th></tr></thead>
          <tbody>{list.map((r, i) => (
            <tr key={r.id}>
              <td style={{ whiteSpace: 'nowrap' }}>{list[i - 1]?.day !== r.day && <b>{md(r.day)}（{wd(r.day)}）{r.day === t ? ' 今日' : r.day === addDays(t, 1) ? ' 明日' : ''}</b>}{r.end > r.day && <small className="muted"> 〜{md(r.end)}</small>}</td>
              <td><a href={`/events/${r.slug}`} target="_blank" rel="noopener">{r.name}</a></td>
              <td>{r.hall}<small className="muted">・{r.pref}</small></td>
              <td style={{ whiteSpace: 'nowrap' }}>{r.start || <span style={{ color: '#b45309' }}>未確認</span>}</td>
              <td style={{ whiteSpace: 'nowrap' }}>{r.inGoogle ? '✅ 登録済み' : r.sent ? '申請済み' : 'まだ'}</td>
              <td style={{ whiteSpace: 'nowrap' }}><Link href={`/admin/events/${r.id}`}>編集</Link></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </>
  );
}
