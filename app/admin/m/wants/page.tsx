import { revalidatePath } from 'next/cache';
import { q } from '@/lib/db';
import { requireAdmin } from '@/lib/admin';
import { cleanPicks, WANTS, type Want } from '@/lib/wantOptions';
import { LIVE_NAME } from '@/lib/themes';
import MHead from '../MHead';

export const dynamic = 'force-dynamic';

const at = (ms: number) => new Date(Number(ms)).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });

const dayOf = (ms: number) => new Date(Number(ms)).toLocaleDateString('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', weekday: 'short' });

async function dropNote(f: FormData) {
  'use server';
  await requireAdmin();
  await q("UPDATE wants SET note = '' WHERE id = $1", [Number(f.get('id'))]);
  revalidatePath('/admin/m/wants');
}

/** 合計：項目を押すと、どのイベントの人が知りたいかが出る（運営者の依頼 2026-12-31） */
function Bars({ rows }: { rows: { w: Want; n: number; evs: [string, number][] }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return <div className="am-bars">{rows.map((r) => (
    <details key={r.w}><summary><span>{WANTS[r.w]}</span><b>{r.n}人 ›</b><i style={{ width: `${Math.max(4, (r.n / max) * 100)}%` }} /></summary>
      <ul>{r.evs.map(([name, n]) => <li key={name}><span>{name}</span><b>{n}人</b></li>)}</ul></details>
  ))}</div>;
}

/** 「ほかに何が知りたいですか？」の答え（運営者の依頼 2026-12-28）。何が何人に押されたか・イベントごと・ひとこと */
export default async function Wants({ searchParams }: { searchParams: Promise<{ all?: string; k?: string }> }) {
  const sp = await searchParams, all = sp.all === '1', live = sp.k === 'live';
  const to = (a: boolean, l: boolean) => { const s = [a && 'all=1', l && 'k=live'].filter(Boolean).join('&'); return `/admin/m/wants${s ? `?${s}` : ''}`; };
  const since = all ? 0 : Date.now() - 7 * 86400e3;
  const rows = (await q<{ id: number; event_id: number; slug: string; name: string; genre_slug: string; picks: string; note: string; created_at: number }>(`SELECT w.id, w.event_id, e.slug, e.name, g.slug AS genre_slug, w.picks, w.note, w.created_at
    FROM wants w JOIN events e ON e.id = w.event_id JOIN genres g ON g.id = e.genre_id WHERE w.created_at >= $1 AND (w.picks <> '' OR w.note <> '') ORDER BY w.created_at DESC LIMIT 5000`, [since])).filter((r) => !live || r.genre_slug === 'music' || LIVE_NAME.test(r.name));
  const count = (list: typeof rows) => {
    const m = new Map<Want, number>();
    for (const r of list) for (const w of cleanPicks(r.picks.split(','))) m.set(w, (m.get(w) ?? 0) + 1);
    return [...m].map(([w, n]) => ({ w, n })).sort((a, b) => b.n - a.n);
  };
  const total = count(rows).map((c) => {
    const m = new Map<string, number>();
    for (const r of rows) if (cleanPicks(r.picks.split(',')).includes(c.w)) m.set(r.name, (m.get(r.name) ?? 0) + 1);
    return { ...c, evs: [...m].sort((a, b) => b[1] - a[1]) };
  });
  // 答えた日ごと（新しい日が上）→ その日のイベント（最後に答えがあったものが上）。運営者の依頼 2026-12-31：日付順に
  const days = new Map<string, Map<number, typeof rows>>();
  for (const r of rows) {
    const d = dayOf(r.created_at), m = days.get(d) ?? days.set(d, new Map()).get(d)!;
    (m.get(r.event_id) ?? m.set(r.event_id, []).get(r.event_id)!).push(r);
  }
  const notes = rows.filter((r) => r.note).slice(0, 100);
  return (
    <div className="admin-m">
      <MHead back />
      <h1 className="am-h1">💡 知りたい情報</h1>
      <p className="am-sub">イベントのページの「ほかに何が知りたいですか？」の答えです（運営者の端末は数えません）。</p>
      <p className="am-sub">{all ? <><a href={to(false, live)}>今週</a>｜<b>すべて</b></> : <><b>今週（7日間）</b>｜<a href={to(true, live)}>すべて</a></>}</p>
      <p className="am-want-k"><a href={to(all, false)} className={live ? '' : 'on'}>全部のイベント</a><a href={to(all, true)} className={live ? 'on' : ''}>🎤 ライブだけ</a></p>
      {rows.length === 0 ? <p className="am-card">まだ答えがありません</p> : <>
        <section className="am-card"><p className="am-label">合計<small>答えた人 {rows.length}人・押すとどのイベントか出ます</small></p><Bars rows={total} /></section>
        <section className="am-card">
          <p className="am-label">✏️ ひとこと<small>{notes.length}件</small></p>
          {notes.length === 0 && <p className="am-sub">まだありません</p>}
          {notes.map((r) => (
            <div key={r.id} className="am-want-n">
              <div><b>{r.note}</b><small>{r.name}・{at(r.created_at)}</small></div>
              <form action={dropNote}><input type="hidden" name="id" value={r.id} /><button className="am-xmini am-mini-ghost" aria-label="このひとことを消す">×</button></form>
            </div>
          ))}
        </section>
        <section className="am-card">
          <p className="am-label">イベントごと<small>日付の新しい順</small></p>
          {[...days].map(([d, evs]) => (
            <div key={d}>
              <p className="am-want-d">📅 {d}<small>{[...evs.values()].reduce((n, l) => n + l.length, 0)}人</small></p>
              {[...evs.values()].map((l) => (
                <div key={l[0].event_id} className="am-want-e">
                  <a href={`/events/${l[0].slug}`}>{l[0].name}<b>{l.length}人 ›</b></a>
                  <ul>{count(l).map((c) => <li key={c.w}>{WANTS[c.w]}<b>{c.n}人</b></li>)}</ul>
                  {l.filter((r) => r.note).map((r) => <p key={r.id}>✏️ {r.note}</p>)}
                </div>
              ))}
            </div>
          ))}
        </section>
      </>}
    </div>
  );
}
