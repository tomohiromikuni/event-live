import Link from 'next/link';
import { revalidatePath } from 'next/cache';
import { q } from '@/lib/db';
import { requireAdmin } from '@/lib/admin';
import { KIND_LABEL } from '@/lib/inquiry';
import { redirect } from 'next/navigation';
import { applyRequest, checkDomain, parseRequest, plan, replyText, undoRequest } from '@/lib/officialRequest';
import { one } from '@/lib/db';

type Row = { id: number; kind: string; event_id: number | null; event_name: string; reason: string; relation: string; message: string;
  name: string; email: string; mail_sent: number; mail_error: string; status: string; created_at: number; request: string; applied_at: number };

async function setStatus(f: FormData) {
  'use server';
  await requireAdmin();
  await q('UPDATE inquiries SET status = $1 WHERE id = $2', [f.get('status') === 'done' ? 'done' : 'new', Number(f.get('id'))]);
  revalidatePath('/admin/inquiries');
}

/** 公認のご相談：下書きのとおりに切り替える／元に戻す（運営が確認して押す・2026-12） */
async function applyAction(f: FormData) {
  'use server';
  await requireAdmin();
  const err = await applyRequest(Number(f.get('id')));
  revalidatePath('/', 'layout');
  redirect(`/admin/inquiries?${new URLSearchParams({ ...(err ? { err } : { ok: '切り替えました。下の返信文をコピーして送ってください' }) })}#iq-${f.get('id')}`);
}
async function undoAction(f: FormData) {
  'use server';
  await requireAdmin();
  const err = await undoRequest(Number(f.get('id')));
  revalidatePath('/', 'layout');
  redirect(`/admin/inquiries?${new URLSearchParams({ ...(err ? { err } : { ok: '元に戻しました' }) })}#iq-${f.get('id')}`);
}

type Ev = { id: number; slug: string; name: string; official: number; hide_cats: string; staff_ver: number; official_url: string };
const onOff = (v: boolean, on: string, off: string) => (v ? on : off);
/** 下書き：いま → 切り替え後 */
async function RequestDraft({ r }: { r: Row }) {
  const req = parseRequest(r.request);
  if (!req) return null;
  const ev = r.event_id ? await one<Ev>('SELECT id, slug, name, official, hide_cats, staff_ver, official_url FROM events WHERE id = $1', [r.event_id]) : undefined;
  const applied = Number(r.applied_at) > 0;
  if (!ev) {
    return <div className="req-draft"><b>📝 ご依頼の下書き</b><p className="small" style={{ margin: '4px 0 0' }}>イベナウにまだ載っていないイベントのため、自動では切り替えられません。イベントを登録してから、イベント編集の「🤝 公認ページ・現地スタッフ」で切り替えてください。</p></div>;
  }
  const dc = checkDomain(r.email, ev.official_url);
  const next = plan(ev, req);
  const rows: [string, string, string][] = [
    ['公認', onOff(!!ev.official, '✓ 公認', 'なし'), onOff(!!next.official, '✓ 公認', 'なし')],
    ['トイレ・シャトルバス', onOff(ev.hide_cats.includes('toilet'), '非表示', '表示'), onOff(next.hide_cats.includes('toilet'), '非表示（駐車場だけ）', '表示')],
    ['スタッフ用リンク', onOff(ev.staff_ver > 0, '発行中', '未発行'), onOff(next.staff_ver > 0, ev.staff_ver > 0 ? '発行中（そのまま）' : '発行する', '未発行')],
  ];
  const reply = applied ? await replyText(r.id) : '';
  return (
    <div className="req-draft">
      <b>📝 ご依頼の下書き{applied && <span className="req-done">　✅ 切り替え済み（{new Date(Number(r.applied_at)).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' })}）</span>}</b>
      <table className="req-table"><thead><tr><th></th><th>{applied ? '前' : 'いま'}</th><th>{applied ? '' : '→ 切り替え後'}</th></tr></thead>
        <tbody>{rows.map(([k, a, b]) => <tr key={k} className={a !== b && !applied ? 'chg' : ''}><td>{k}</td><td>{applied ? '' : a}</td><td>{applied ? '' : b}</td></tr>)}</tbody></table>
      <p className={`req-domain ${dc.level}`}>{dc.text}</p>
      {!applied ? (
        <form action={applyAction}><input type="hidden" name="id" value={r.id} /><button className="btn sm">この内容で切り替える</button>
          <span className="muted small">　押すとすぐ公開ページに反映されます（元に戻せます）</span></form>
      ) : (
        <>
          <label className="small" style={{ fontWeight: 700 }}>主催者への返信文（コピーして、{r.email} へ送ってください）</label>
          <textarea readOnly rows={12} defaultValue={reply} style={{ width: '100%', fontSize: 12.5 }} />
          <form action={undoAction} style={{ marginTop: 6 }}><input type="hidden" name="id" value={r.id} /><button className="btn ghost sm">元に戻す</button>
            <span className="muted small">　公認・表示を前の状態に戻し、今回発行したスタッフ用リンクは止めます</span></form>
        </>
      )}
    </div>
  );
}

const PER_PAGE = 10;

export default async function Inquiries({ searchParams }: { searchParams: Promise<{ all?: string; page?: string; ok?: string; err?: string }> }) {
  const { all, page: pg, ok, err } = await searchParams;
  const where = `kind <> 'removal' ${all ? '' : "AND status = 'new'"}`;
  const [{ n: total }] = await q<{ n: number }>(`SELECT COUNT(*)::int AS n FROM inquiries WHERE ${where}`);
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  const page = Math.min(Math.max(Number(pg) || 1, 1), pages);
  const rows = await q<Row>(`SELECT * FROM inquiries WHERE ${where} ORDER BY created_at DESC LIMIT $1 OFFSET $2`, [PER_PAGE, (page - 1) * PER_PAGE]);
  const pageHref = (n: number) => `/admin/inquiries?${new URLSearchParams({ ...(all ? { all: '1' } : {}), ...(n > 1 ? { page: String(n) } : {}) })}`;
  const mailOn = !!(process.env.CONTACT_EMAIL && process.env.RESEND_API_KEY);
  return (
    <>
      <div className="section-head">
        <h2>{all ? '問い合わせ（すべて）' : '未対応の問い合わせ'}（{total}件）</h2>
        <span className="small" style={{ display: 'flex', gap: 12 }}>
          <Link href="/admin/removals">削除依頼へ →</Link>
          <Link href={all ? '/admin/inquiries' : '/admin/inquiries?all=1'}>{all ? '未対応だけ表示' : 'すべて表示'}</Link>
        </span>
      </div>
      <p className="muted small">
        {mailOn ? '新しい申請・問い合わせは、設定したメールアドレスにも通知されます。'
          : '⚠️ メール通知が未設定です（環境変数 CONTACT_EMAIL と RESEND_API_KEY）。届いた内容はこの画面で確認できます。'}
        掲載停止の申請（削除依頼）は、左メニューの<Link href="/admin/removals" style={{ textDecoration: 'underline' }}>削除依頼</Link>にまとめています。
      </p>
      {ok && <div className="flash">{ok}</div>}
      {err && <div className="flash" style={{ background: '#fee2e2', color: '#991b1b' }}>⚠️ {err}</div>}
      <div style={{ display: 'grid', gap: 10 }}>
        {rows.length === 0 && <div className="empty">未対応のものはありません</div>}
        {rows.map((r) => (
          <div key={r.id} id={`iq-${r.id}`} className="panel" style={{ marginTop: 0, opacity: r.status === 'done' ? 0.6 : 1, scrollMarginTop: 70 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 6 }}>
              <span className={`badge ${r.kind === 'removal' ? 'canceled' : ''}`} style={r.kind === 'removal' ? undefined : { background: '#e2e8f0' }}>{KIND_LABEL[r.kind]}</span>
              <span className="muted small">#{r.id}・{new Date(r.created_at).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' })}</span>
              {!r.mail_sent && <span className="muted small">（メール未送信{r.mail_error ? `：${r.mail_error}` : ''}）</span>}
            </div>
            {r.event_name && (
              <div style={{ fontWeight: 700 }}>
                {r.event_id ? <Link href={`/admin/events/${r.event_id}`} style={{ color: 'var(--brand)' }}>{r.event_name}</Link> : r.event_name}
                {r.event_id && <span className="small" style={{ fontWeight: 400 }}>　（このイベントのページから送信）</span>}
              </div>
            )}
            <div className="small"><strong>{r.kind === 'removal' ? '理由' : '種類'}：</strong>{r.reason}{r.relation && `　／　ご関係：${r.relation}`}</div>
            {r.message && <p style={{ whiteSpace: 'pre-wrap', margin: '6px 0', fontSize: 14 }}>{r.message}</p>}
            {r.request && <RequestDraft r={r} />}
            <div className="small muted">{r.name || '（お名前なし）'}・<a href={`mailto:${r.email}`} style={{ textDecoration: 'underline' }}>{r.email}</a></div>
            <form action={setStatus} style={{ marginTop: 8 }}>
              <input type="hidden" name="id" value={r.id} />
              <input type="hidden" name="status" value={r.status === 'done' ? 'new' : 'done'} />
              {r.status === 'done'
                ? <button className="btn ghost sm">未対応に戻す</button>
                : <button className="btn sm">対応済みにする</button>}
            </form>
          </div>
        ))}
      </div>
      {pages > 1 && (
        <nav className="small" style={{ display: 'flex', gap: 12, justifyContent: 'center', alignItems: 'center', margin: '16px 0' }} aria-label="ページ">
          {page > 1 ? <Link href={pageHref(page - 1)}>← 前の10件</Link> : <span className="muted">← 前の10件</span>}
          <span>{page} / {pages}ページ</span>
          {page < pages ? <Link href={pageHref(page + 1)}>次の10件 →</Link> : <span className="muted">次の10件 →</span>}
        </nav>
      )}
    </>
  );
}
