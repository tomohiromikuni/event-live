'use client';
import { useId, useState } from 'react';
import type { GoodsReport } from '@/lib/goods';

/** 「売り切れあり」を押した人にだけ「なんの商品か教えてください」（運営者の依頼 2026-12-28）。自動で確かめて、すぐ一覧にのる */
export default function SoldWhat({ label, getId, onSent }: { label: string; /** 「売り切れあり」の投稿の番号（まだなら投稿する） */ getId: () => Promise<number | null>; onSent: (t: string, r?: GoodsReport) => void }) {
  const key = useId();
  const [text, setText] = useState('');
  const [sent, setSent] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  async function send() {
    if (busy) return;
    if (!text.trim()) { setErr('商品の名前を書いてください'); return; }
    setBusy(true); setErr('');
    const id = await getId();
    if (!id) { setBusy(false); return; }
    const r = await fetch('/api/goods', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, tip: text }) })
      .then((x) => x.json() as Promise<{ ok: boolean; error?: string; name?: string; report?: GoodsReport }>).catch(() => ({ ok: false, name: '', report: undefined, error: '電波が弱く、送れませんでした。もう一度押してください' }));
    if (r.ok) { setSent([...sent, r.name || text.trim()]); onSent(r.name || text.trim(), r.report); setText(''); } else setErr(r.error ?? '送れませんでした');
    setBusy(false);
  }
  return (
    <form className="gd-w" onSubmit={(e) => { e.preventDefault(); void send(); }}>
      <label htmlFor={key}>{label}<small>（任意）</small></label>
      {sent.length > 0 && <p role="status">✅ 「{sent.at(-1)}」を、商品の一覧にのせました。ありがとうございます！<br />ほかにもあれば、続けて書けます。</p>}
      <div><input id={key} value={text} maxLength={30} placeholder="例：Tシャツ 黒" autoComplete="off" enterKeyHint="send" onChange={(e) => setText(e.target.value)} /><button disabled={busy}>{busy ? '確認中' : '送る'}</button></div>
      {err && <p className="gd-err" role="alert">{err}</p>}
    </form>
  );
}
