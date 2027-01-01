'use client';
import { IcoText } from '@/components/Ico';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { checkNote, WANTS, type Want } from '@/lib/wantOptions';

/**
 * 「ほかに何が知りたいですか？」（運営者の依頼 2026-12-28・モックで決定・日本語版のみ）。
 * 押した時点で送る（「送る」を押さずに閉じても数に入る）。ひとことは「送る」で。中身はページに出さず、管理ページだけで読む。
 * 一度答えたイベントでは、次に開いたときは出さない（端末の中にだけ覚える）。
 */
const KEY = 'evenow_wants';
const read = (): number[] => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
const mark = (id: number, on: boolean) => { try { localStorage.setItem(KEY, JSON.stringify([...read().filter((x) => x !== id), ...(on ? [id] : [])].slice(-200))); } catch { /* 覚えられない設定 */ } };

const newRid = () => [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, '0')).join('');

export default function WantBlock({ eventId, options, row = false }: { eventId: number; options: Want[]; /** 1行に折りたたむ（ライブ・試合のページ・v25.5） */ row?: boolean }) {
  const [hidden, setHidden] = useState(false);
  const [picks, setPicks] = useState<Want[]>([]);
  const [note, setNote] = useState('');
  const [other, setOther] = useState(false);
  const [state, setState] = useState<'' | 'busy' | 'done'>('');
  const [err, setErr] = useState('');
  const rid = useRef('');
  const seq = useRef(0); // 続けて押したときに、届く順番が入れ替わっても最後の選択が残るように

  useEffect(() => { if (read().includes(eventId)) setHidden(true); }, [eventId]);

  const post = (p: Want[], n = '') => fetch('/api/wants', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ eventId, rid: rid.current, seq: ++seq.current, picks: p, note: n }), keepalive: true })
    .then((r) => r.json() as Promise<{ ok: boolean; error?: string }>).catch(() => ({ ok: false, error: '送れませんでした。電波の良い所でもう一度押してください' }));

  function tap(w: Want) {
    rid.current ||= newRid();
    const p = picks.includes(w) ? picks.filter((x) => x !== w) : [...picks, w];
    setPicks(p); setErr('');
    mark(eventId, p.length > 0);
    void post(p); // 押した瞬間に送る（少し待つと、すぐ閉じた人の分が届かない）
  }
  async function send() {
    if (state === 'busy') return;
    const c = checkNote(note);
    if (c.error) { setErr(c.error); return; }
    if (!c.note) { setErr('知りたいことを書いてください'); return; }
    rid.current ||= newRid();
    setState('busy'); setErr('');
    const r = await post([...picks, 'other'], c.note);
    if (r.ok) { mark(eventId, true); setState('done'); } else { setState(''); setErr(r.error ?? '送れませんでした'); }
  }

  if (hidden) return null;
  const wrap = (x: ReactNode) => (row ? <details className="mc-row"><summary><span className="mc-ic" style={{ background: '#fff4c9' }} aria-hidden>💡</span><span className="mc-tx"><h2>ほかに知りたいこと</h2><small>押すだけ・次に載せる情報の参考にします</small></span><span className="mc-go" aria-hidden data-open="開く ▾" data-close="閉じる ▴" /></summary><div className="mc-body mc-want">{x}</div></details> : x);
  if (state === 'done') return wrap( <section className="want" role="status"><p className="want-thx">ありがとうございます！</p><p className="want-sub">次に載せる情報の参考にします。</p></section>);
  return wrap(
    <section className="want" aria-labelledby="want-h">
      <h2 id="want-h">ほかに何が知りたいですか？</h2>
      <p className="want-sub">押すだけ・いくつでも。次に載せる情報の参考にします</p>
      <div className="want-g">
        {options.map((w) => <button key={w} type="button" className="want-c" aria-pressed={picks.includes(w)} onClick={() => tap(w)}><IcoText t={WANTS[w]} /></button>)}
        {/* 「その他」は書いて送ったときに数える（押しただけでは送らない） */}
        <button type="button" className="want-c" aria-pressed={other} aria-expanded={other} onClick={() => { setOther(!other); setErr(''); }}>{WANTS.other}</button>
      </div>
      {picks.length > 0 && !other && <p className="want-ok" role="status">✅ 受け取りました。ありがとうございます！</p>}
      {other && <form className="want-o" onSubmit={(ev) => { ev.preventDefault(); void send(); }}>
        <label htmlFor="want-n">知りたいことを書いてください（60字まで）</label>
        <input id="want-n" autoFocus placeholder="例：再入場できるか知りたい" value={note} maxLength={60} autoComplete="off" enterKeyHint="send" onChange={(ev) => setNote(ev.target.value)} />
        <p className="want-n">ページには出ません。運営だけが読みます。名前や連絡先は書かないでください。</p>
        {err && <p className="want-err" role="alert">{err}</p>}
        <button className="want-b" disabled={state === 'busy'}>{state === 'busy' ? '送っています…' : '送る'}</button>
      </form>}
    </section>
  );
}
