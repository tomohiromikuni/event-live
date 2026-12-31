'use client';
import { useId, useState } from 'react';
import type { GoodsReport } from '@/lib/goods';

/** 「売り切れあり」を押した人にだけ「なんの商品か教えてください」（運営者の依頼 2026-12-28）。自動で確かめて、すぐ一覧にのる */
export default function SoldWhat({ label, posted, quick, getId, onSent }: { label: string; /** 「売り切れあり」がもう投稿できている */ posted: boolean; /** 押すだけで選べる商品 */ quick: string[]; /** 「売り切れあり」の投稿の番号（まだなら投稿する） */ getId: () => Promise<number | null>; onSent: (t: string, r?: GoodsReport) => void }) {
  const key = useId();
  const [text, setText] = useState('');
  const [sent, setSent] = useState<string[]>([]);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  async function send(pick = '') {
    if (busy) return;
    const name = pick || text.trim();
    if (!name) { setErr('商品の名前を書いてください'); return; }
    setBusy(name); setErr('');
    const id = await getId();
    if (!id) { setBusy(''); return; }
    const r = await fetch('/api/goods', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, tip: name }) })
      .then((x) => x.json() as Promise<{ ok: boolean; error?: string; name?: string; report?: GoodsReport }>).catch(() => ({ ok: false, name: '', report: undefined, error: '電波が弱く、送れませんでした。もう一度押してください' }));
    if (r.ok) { setSent([...sent, r.name || name]); onSent(r.name || name, r.report); if (!pick) setText(''); } else setErr(r.error ?? '送れませんでした');
    setBusy('');
  }
  return (
    <form className="gd-w" onSubmit={(e) => { e.preventDefault(); void send(); }}>
      {posted && !sent.length && <p className="gd-ok" role="status">✅ 「売り切れあり」を投稿しました</p>}
      <label htmlFor={key}>{label}<small>（分かれば）</small></label>
      {sent.length > 0 && <p role="status">✅ 「{sent.at(-1)}」の売り切れを投稿しました。ありがとうございます！<br />ほかにもあれば、続けてどうぞ。</p>}
      {quick.length > 0 && <div className="gd-q">{quick.map((x) => <button key={x} type="button" disabled={!!busy || sent.includes(x)} aria-pressed={sent.includes(x)} onClick={() => void send(x)}>{sent.includes(x) ? '✅ ' : ''}{busy === x ? '送信中' : x}</button>)}</div>}
      <div><input id={key} value={text} maxLength={30} placeholder={quick.length ? 'ほかの商品（例：Tシャツ 黒）' : '例：Tシャツ 黒'} autoComplete="off" enterKeyHint="send" onChange={(e) => setText(e.target.value)} /><button disabled={!!busy}>{busy && busy === text.trim() ? '確認中' : '送る'}</button></div>
      {err && <p className="gd-err" role="alert">{err}</p>}
    </form>
  );
}
