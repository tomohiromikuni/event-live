import Link from 'next/link';
import { revalidatePath } from 'next/cache';
import { q } from '@/lib/db';
import { requireAdmin } from '@/lib/admin';
import { resolveRemoval } from '@/lib/removal';
import { replyLinks } from '@/lib/replyMail';
import MHead from '../MHead';

export const dynamic = 'force-dynamic';

type Row = { id: number; kind: string; event_id: number | null; event_name: string; reason: string; relation: string; message: string;
  name: string; email: string; created_at: number; request: string; slug: string | null; published: number | null };

async function doneAction(f: FormData) {
  'use server';
  await requireAdmin();
  await q("UPDATE inquiries SET status = 'done' WHERE id = $1 AND kind <> 'removal'", [Number(f.get('id'))]);
  revalidatePath('/admin', 'layout');
}
async function unpublishAction(f: FormData) { 'use server'; await resolveRemoval(f, 'unpublish'); }
async function keepAction(f: FormData) { 'use server'; await resolveRemoval(f, 'keep'); }

function when(ms: number) {
  const d = new Date(Number(ms) + 9 * 3600e3), z = (x: number) => String(x).padStart(2, '0');
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${z(d.getUTCHours())}:${z(d.getUTCMinutes())}`;
}

/**
 * スマホ用：問い合わせ・削除依頼の未対応（運営者の依頼 2026-12）。読みやすいカードで、その場で「対応済み」「掲載を停止」「掲載を続ける」まで。
 * 公認のご相談・開催場所の修正など、下書きの確認が要るものはパソコン版へ。
 */
export default async function Inbox({ searchParams }: { searchParams: Promise<{ k?: string }> }) {
  const removal = (await searchParams).k === 'removal';
  const rows = await q<Row>(`SELECT i.*, e.slug, e.published FROM inquiries i LEFT JOIN events e ON e.id = i.event_id
    WHERE i.status = 'new' AND i.kind ${removal ? "= 'removal'" : "<> 'removal'"} ORDER BY i.created_at DESC LIMIT 50`);
  return (
    <div className="admin-m">
      <MHead /><p className="am-backrow"><Link href="/admin/m" className="am-back">‹ 戻る</Link><strong>{removal ? '🗑 削除依頼' : '✉️ 問い合わせ'}（未対応 {rows.length}件）</strong></p>
      {rows.length === 0 && <p className="am-card">未対応はありません 🎉</p>}
      {rows.map((r) => {
        const needsPc = !removal && (!!r.request || /開催場所|公認/.test(r.reason));
        return (
          <section key={r.id} className="am-card am-inq">
            <p className="am-sub">{when(r.created_at)}{r.reason ? `・${r.reason}` : ''}{r.relation ? `・${r.relation}` : ''}</p>
            {(r.event_name || r.slug) && (
              <p className="am-ev">{r.slug ? <a href={`/events/${r.slug}`} target="_blank" rel="noopener">{r.event_name || 'イベント'} ↗</a> : r.event_name}
                {r.published === 0 && <span className="am-tag">非公開</span>}</p>
            )}
            {r.message && <p className="am-msg">{r.message}</p>}
            <p className="am-sub">{r.name || '（お名前なし）'}・{r.email || 'メールアドレスなし（返信できません）'}</p>
            {r.email && <details className="am-reply">
              <summary>✉️ 返信する</summary>
              <p className="am-sub">文面を選ぶと、メールアプリが宛先・件名・本文入りで開きます。直してから送信してください。</p>
              <div className="am-reply-list">{replyLinks(r).map((l) => <a key={l.label} href={l.href} className="am-reply-btn">{l.label}</a>)}</div>
            </details>}
            <div className="am-acts">
              {removal ? (<>
                <form action={unpublishAction}><input type="hidden" name="id" value={r.id} /><button className="btn sm">掲載を停止する</button></form>
                <form action={keepAction}><input type="hidden" name="id" value={r.id} /><button className="btn sm ghost">掲載を続ける</button></form>
              </>) : needsPc ? (
                <a className="btn sm ghost" href={`/admin/m/pc?to=/admin/inquiries%23iq-${r.id}`}>パソコン版で確認する（下書きあり）</a>
              ) : (
                <form action={doneAction}><input type="hidden" name="id" value={r.id} /><button className="btn sm">{r.email ? '返信したので対応済みにする' : '対応済みにする'}</button></form>
              )}
            </div>
          </section>
        );
      })}
      <p className="am-foot"><a href={`/admin/m/pc?to=/admin/${removal ? 'removals' : 'inquiries'}`}>パソコン版で開く</a></p>
    </div>
  );
}
