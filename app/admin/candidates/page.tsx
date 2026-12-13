import Link from 'next/link';
import Pager, { PER_PAGE, pageOf } from '../Pager';
import { q } from '@/lib/db';
import { ApproveForm } from '@/components/admin/CollectForms';
import { mergeCandidate, rejectCandidate } from '../collect-actions';
import type { Extracted } from '@/lib/collect/extract';
import { candidateDiff, settlePendingCandidates } from '@/lib/collect/merge';

// 地図の自動作成（外部の地図データ・AIの読み取り）を含むため、1回の処理時間の上限を長めにする
export const maxDuration = 60;

type Row = { id: number; data: string; source_url: string; confidence: number; status: string; note: string; match_event_id: number | null;
  match_name: string | null; match_start: string | null; match_end: string | null; created_at: number; event_id: number | null };

const FIELDS: [keyof Extracted, string][] = [
  ['start_date', '開始日'], ['end_date', '終了日'], ['time_text', '時間'], ['prefecture', '都道府県'], ['city', '市区町村'],
  ['venue_name', '会場'], ['address', '住所'], ['organizer', '主催'], ['official_url', '公式サイト'], ['access', 'アクセス'],
  ['parking_info', '駐車場'], ['shuttle_info', 'シャトルバス'], ['traffic_info', '交通規制'], ['toilet_info', 'トイレ'], ['food_info', '飲食エリア'], ['ticket_info', '料金'], ['summary', '概要'],
];
const STATUS: Record<string, string> = { scheduled: '開催予定', canceled: '中止', postponed: '延期', unknown: '未確認' };

export default async function CandidatesPage({ searchParams }: { searchParams: Promise<{ all?: string; pg?: string }> }) {
  const { all, pg: pgRaw } = await searchParams;
  const pg = pageOf(pgRaw);
  // 開いたときにも、既存のイベントと同じ候補を自動でまとめる（空欄だけ埋める。違う回・別の場所は残す）
  await settlePendingCandidates().catch(() => null);
  const rows = await q<Row>(`SELECT c.*, e.name AS match_name, e.start_date AS match_start, e.end_date AS match_end
    FROM event_candidates c LEFT JOIN events e ON e.id = c.match_event_id
    ${all ? '' : "WHERE c.status = 'pending'"} ORDER BY c.status = 'pending' DESC, c.confidence DESC, c.id DESC LIMIT ${PER_PAGE} OFFSET ${(pg - 1) * PER_PAGE}`);
  const listTotal = (await q<{ n: number }>(`SELECT COUNT(*)::int AS n FROM event_candidates c ${all ? '' : "WHERE c.status = 'pending'"}`))[0]?.n ?? 0;
  const pageHref = (n: number) => `/admin/candidates?${new URLSearchParams({ ...(all ? { all: '1' } : {}), ...(n > 1 ? { pg: String(n) } : {}) })}`;
  // 既存のイベントと同じ可能性がある候補は、いまの掲載内容と見比べる
  const matchIds = [...new Set(rows.filter((r) => r.status === 'pending' && r.match_event_id).map((r) => r.match_event_id!))];
  const evs = matchIds.length
    ? await q<Record<string, unknown> & { id: number }>(`SELECT * FROM events WHERE id IN (${matchIds.map((_, i) => `$${i + 1}`).join(',')})`, matchIds)
    : [];
  const evById = new Map(evs.map((e) => [e.id, e]));
  return (
    <>
      <div className="section-head">
        <h1 className="admin-title" style={{ margin: 0 }}>{all ? '候補（すべて）' : '確認が必要な候補'}（{listTotal}件）</h1>
        <Link href={all ? '/admin/candidates' : '/admin/candidates?all=1'}>{all ? '確認待ちだけ表示' : '処理済みも表示'}</Link>
      </div>
      <Pager page={pg} total={listTotal} href={pageHref} />
      <p className="muted small">
        AIが情報源から抜き出した内容です。<strong>「未確認」の項目は推測で埋めていません。</strong>情報元のページで内容を確かめてから承認してください。
        承認すると<strong>非公開</strong>のイベントができます（会場マップを作ってから公開）。
      </p>
      {rows.length === 0 && <div className="empty">確認待ちの候補はありません</div>}
      {rows.map((r) => {
        const d = JSON.parse(r.data) as Extracted & { map_links?: string[] };
        return (
          <div key={r.id} className="panel cand">
            <div className="cand-head">
              <strong className="cand-name">{d.name}</strong>
              <span className={`cand-conf ${r.confidence >= 80 ? 'hi' : r.confidence >= 55 ? 'mid' : 'lo'}`}>信頼度 {r.confidence}</span>
              <span className="tag">{STATUS[d.status] ?? d.status}</span>
              {r.status !== 'pending' && <span className="tag">{{ approved: '承認済み', rejected: '却下', merged: '既存に反映', auto: '自動公開' }[r.status]}</span>}
            </div>
            <div className="small">情報元：<a href={r.source_url} target="_blank" rel="noopener noreferrer">{r.source_url}</a></div>
            {r.note && r.status === 'pending' && <div className="small" style={{ color: '#b45309', fontWeight: 700 }}>{r.note}</div>}
            {r.match_event_id && (
              <div className="cand-match">
                ⚠️ 既存のイベント「<Link href={`/admin/events/${r.match_event_id}`}>{r.match_name}</Link>」（{r.match_start}〜{r.match_end}）と同じ可能性があります
              </div>
            )}
            {r.status === 'pending' && r.match_event_id && evById.has(r.match_event_id) && (() => {
              const diff = candidateDiff(evById.get(r.match_event_id)!, d);
              return (
                <form action={mergeCandidate} className="cand-diff">
                  <input type="hidden" name="id" value={r.id} />
                  <div className="small" style={{ fontWeight: 800, margin: '8px 0 4px' }}>いまの掲載内容との違い（反映する項目にチェック）</div>
                  {diff.length === 0 ? <div className="small muted">掲載内容と違う項目はありません（反映すると情報元の確認日だけ更新します）</div> : (
                    <table className="cand-table"><thead><tr><th></th><th>いまの掲載</th><th>候補（情報元）</th></tr></thead><tbody>
                      {diff.map((x) => (
                        <tr key={x.key}>
                          <th><label><input type="checkbox" name="fields" value={x.key} defaultChecked={x.defaultOn} /> {x.label}</label></th>
                          <td>{x.current || <span className="muted">（空欄）</span>}</td>
                          <td><strong>{x.next}</strong></td>
                        </tr>
                      ))}
                    </tbody></table>
                  )}
                  <button className="btn sm" style={{ marginTop: 6 }}>チェックした項目を「{r.match_name}」に反映</button>
                </form>
              );
            })()}
            <details className="small" open={!r.match_event_id}><summary>候補の全項目</summary>
            <table className="cand-table"><tbody>
              {FIELDS.map(([k, label]) => {
                const v = d[k] as string | null;
                return <tr key={k}><th>{label}</th><td>{v ? v : <span className="muted">未確認</span>}</td></tr>;
              })}
              {d.map_links?.length ? <tr><th>マイマップ</th><td>{d.map_links.map((u) => <a key={u} href={u} target="_blank" rel="noopener noreferrer">{u}</a>)}</td></tr> : null}
            </tbody></table>
            </details>
            <details className="small"><summary>AIが根拠にした本文</summary>
              <div>名前：{d.evidence?.name ?? '—'}</div><div>日付：{d.evidence?.date ?? '—'}</div><div>場所：{d.evidence?.place ?? '—'}</div>
            </details>
            {r.status === 'pending' ? (
              <div className="cand-actions">
                <ApproveForm id={r.id} name={d.name} start={d.start_date} end={d.end_date} pref={d.prefecture} />
                <form action={rejectCandidate}><input type="hidden" name="id" value={r.id} /><button className="btn sm ghost">却下</button></form>
              </div>
            ) : r.event_id ? <div className="small"><Link href={`/admin/events/${r.event_id}`}>作成・反映したイベントを開く</Link></div> : null}
          </div>
        );
      })}
      <Pager page={pg} total={listTotal} href={pageHref} />
    </>
  );
}
