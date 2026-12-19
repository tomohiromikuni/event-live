'use client';
import { useState } from 'react';
import { markIndexRequestedNow } from '../actions';

/** スマホの管理ページ：Google に登録をお願いするページの1件（「検査を開く」「コピー」を押した時点で済み・パソコン版と同じ記録） */
export default function MIndexRow({ slug, name, big, url, inspect }: { slug: string; name: string; big: boolean; url: string; inspect: string }) {
  const [done, setDone] = useState(false);
  const [copied, setCopied] = useState(false);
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
    <div className="am-xrow" style={{ opacity: done ? 0.55 : 1 }}>
      <div className="am-xname" style={{ fontSize: 14, fontWeight: 700 }}>{big ? '⭐ ' : ''}{name}</div>
      <div className="am-xacts">
        <a className="am-xbtn" href={inspect} target="_blank" rel="noopener noreferrer" onClick={mark}>{done ? '✓ 済み（もう一度開く）' : '🔎 検査を開く'}</a>
        <button type="button" className="am-xmini" style={{ width: 72 }} onClick={copy}>{copied ? '✓' : '📋 URL'}</button>
      </div>
    </div>
  );
}
