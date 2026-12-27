import { withSex } from '@/lib/toiletSex';
import Link from 'next/link';
import Pager, { PER_PAGE, pageOf } from '../Pager';
import { q, type Param } from '@/lib/db';
import { moderateReport } from '../actions';

type Row = { sex: string; id: number; label: string; level: number; created_at: number; hidden: number; flag_count: number; client_id: string;
  spot: string; event: string; event_id: number; open_flags: number; reasons: string | null };

export default async function AdminReports({ searchParams }: { searchParams: Promise<{ event?: string; flagged?: string; pg?: string }> }) {
  const sp = await searchParams;
  const pg = pageOf(sp.pg);
  const where = ['1 = 1'];
  const args: Param[] = [];
  if (sp.event && /^\d+$/.test(sp.event)) { args.push(Number(sp.event)); where.push(`r.event_id = $${args.length}`); }
  if (sp.flagged) where.push('EXISTS (SELECT 1 FROM report_flags f WHERE f.report_id = r.id AND f.resolved = 0)');
  const rows = await q<Row>(`SELECT r.id, r.label, r.level, r.created_at, r.hidden, r.flag_count, r.client_id, r.sex, s.name AS spot, e.name AS event, e.id AS event_id,
      (SELECT COUNT(*)::int FROM report_flags f WHERE f.report_id = r.id AND f.resolved = 0) AS open_flags,
      (SELECT string_agg(NULLIF(f.reason, ''), ' / ') FROM report_flags f WHERE f.report_id = r.id) AS reasons
    FROM reports r JOIN spots s ON s.id = r.spot_id JOIN events e ON e.id = r.event_id
    WHERE ${where.join(' AND ')} ORDER BY r.created_at DESC LIMIT ${PER_PAGE} OFFSET ${(pg - 1) * PER_PAGE}`, args);
  const listTotal = (await q<{ n: number }>(`SELECT COUNT(*)::int AS n FROM reports r WHERE ${where.join(' AND ')}`, args))[0]?.n ?? 0;
  const pageHref = (n: number) => `/admin/reports?${new URLSearchParams({ ...(sp.event ? { event: sp.event } : {}), ...(sp.flagged ? { flagged: '1' } : {}), ...(n > 1 ? { pg: String(n) } : {}) })}`;

  return (
    <>
      <div className="section-head">
        <h2>{sp.flagged ? '通報された投稿' : '投稿一覧'}（{listTotal}件）</h2>
        {(sp.event || sp.flagged) && <Link href="/admin/reports">すべて表示</Link>}
      </div>
      <p className="muted small">通報が3件に達した投稿は自動で非表示になります。投稿者はブラウザ単位の匿名IDで表示しています。</p>
      <Pager page={pg} total={listTotal} href={pageHref} />
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>投稿時刻</th><th>イベント／地点</th><th>内容</th><th>投稿者ID</th><th>通報</th><th>操作</th></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={6} className="muted">該当する投稿はありません</td></tr>}
            {rows.map((r) => (
              <tr key={r.id} style={{ opacity: r.hidden ? 0.5 : 1 }}>
                <td style={{ whiteSpace: 'nowrap' }}>{new Date(r.created_at).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' })}</td>
                <td><Link href={`/admin/reports?event=${r.event_id}`}>{r.event}</Link><br /><span className="muted">{withSex(r.spot, r.sex)}</span></td>
                <td><strong>{r.label}</strong>{r.hidden ? <span className="badge" style={{ background: '#e2e8f0', marginLeft: 4 }}>非表示</span> : null}</td>
                <td><Link href={`/admin/reports?event=${r.event_id}`} className="muted" title={r.client_id}>{r.client_id.slice(0, 8)}</Link></td>
                <td style={{ color: r.open_flags ? 'var(--danger)' : undefined }}>{r.flag_count}{r.open_flags ? `（未対応${r.open_flags}）` : ''}{r.reasons && <><br /><span className="small">{r.reasons}</span></>}</td>
                <td>
                  {/* ボタンごとに小さなフォームにして、操作の種類を hidden で送る（押したボタンの値はサーバーに届かないため） */}
                  <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                    {([
                      r.hidden ? ['show', '再表示', 'ghost'] : ['hide', '非表示', 'ghost'],
                      ...(r.open_flags > 0 ? [['resolve', '問題なし', 'ghost']] : []),
                      ['delete', '削除', 'danger'],
                    ] as [string, string, string][]).map(([op, label, cls]) => (
                      <form key={op} action={moderateReport}>
                        <input type="hidden" name="id" value={r.id} />
                        <input type="hidden" name="op" value={op} />
                        <button className={`btn ${cls} sm`}>{label}</button>
                      </form>
                    ))}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager page={pg} total={listTotal} href={pageHref} />
    </>
  );
}
