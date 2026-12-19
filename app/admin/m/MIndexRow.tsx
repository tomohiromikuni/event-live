'use client';
import { useState } from 'react';
import { markIndexRequestedNow } from '../actions';

/**
 * スマホの管理ページ：Google に登録をお願いするページの1件（押した時点で済み・パソコン版と同じ記録）。
 * スマホでは URL を入れた状態の「URL検査」のリンクが Google 側で 404 になったため（運営者の報告 2026-12）、
 * URL をコピーしてから Search Console のトップを開き、上の検索欄に貼ってもらう。
 */
export default function MIndexRow({ slug, name, big, url, home }: { slug: string; name: string; big: boolean; url: string; home: string }) {
  const [done, setDone] = useState(false);
  const [copied, setCopied] = useState(false);
  const mark = () => { if (!done) { setDone(true); markIndexRequestedNow(slug).catch(() => setDone(false)); } };
  const copy = () => {
    try { void navigator.clipboard.writeText(url).catch(() => fallback()); } catch { fallback(); }
    setCopied(true); setTimeout(() => setCopied(false), 2000);
    mark();
  };
  const fallback = () => {
    try {
      const t = document.createElement('textarea'); t.value = url; t.style.position = 'fixed'; t.style.opacity = '0';
      document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove();
    } catch { /* コピーできない端末は、ボタンの「コピー」を使う */ }
  };
  return (
    <div className="am-xrow" style={{ opacity: done ? 0.55 : 1 }}>
      <div className="am-xname" style={{ fontSize: 14, fontWeight: 700 }}>{big ? '⭐ ' : ''}{name}</div>
      <div className="am-xacts">
        <a className="am-xbtn" href={home} target="_blank" rel="noopener noreferrer" onClick={copy}>{done ? '✓ 済み（もう一度開く）' : '📋 コピーして開く'}</a>
        <button type="button" className="am-xmini" style={{ width: 72 }} onClick={copy}>{copied ? '✓' : 'コピー'}</button>
      </div>
    </div>
  );
}
