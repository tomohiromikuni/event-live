'use client';
import { useState } from 'react';
import { markIndexRequestedNow } from './actions';

/** Google に登録をお願いするページの1行。「📋 コピー」「🔎 検査を開く」を押した時点で済みにする（運営者の依頼 2026-12） */
export default function IndexRow({ slug, name, big, url, inspect }: { slug: string; name: string; big: boolean; url: string; inspect: string }) {
  const [copied, setCopied] = useState(false);
  const [done, setDone] = useState(false);
  const mark = () => { if (!done) { setDone(true); markIndexRequestedNow(slug).catch(() => setDone(false)); } };
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); }
    catch {
      const t = document.createElement('textarea'); t.value = url; t.style.position = 'fixed'; t.style.opacity = '0';
      document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove();
    }
    setCopied(true); setTimeout(() => setCopied(false), 2000);
    mark();
  };
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '4px 0', flexWrap: 'wrap', opacity: done ? 0.6 : 1 }}>
      <span style={{ fontWeight: 800 }}>{big ? '⭐ ' : ''}{name}</span>
      <input readOnly value={url} style={{ flex: '1 1 260px', fontSize: 12 }} />
      <a className="btn small" href={inspect} target="_blank" rel="noopener noreferrer" onClick={mark}>🔎 検査を開く</a>
      <button type="button" className={`btn sm${copied ? ' ghost' : ''}`} onClick={copy} style={{ minWidth: 96 }}>{copied ? '✓ コピーしました' : '📋 コピー'}</button>
      {done && <span style={{ color: '#15803d', fontWeight: 800 }}>✓ 済み</span>}
    </div>
  );
}
