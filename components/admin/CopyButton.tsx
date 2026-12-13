'use client';
import { useState } from 'react';

/** 文字をワンタップでコピーするボタン（管理画面用）。押すと「✓ コピーしました」に2秒変わる */
export default function CopyButton({ text, label = 'コピー' }: { text: string; label?: string }) {
  const [ok, setOk] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); }
    catch {
      // 古いブラウザ・許可が無いとき：見えない入力欄を使ってコピー
      const t = document.createElement('textarea'); t.value = text; t.style.position = 'fixed'; t.style.opacity = '0';
      document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove();
    }
    setOk(true); setTimeout(() => setOk(false), 2000);
  };
  return <button type="button" className={`btn sm${ok ? " ghost" : ""}`} onClick={copy} style={{ minWidth: 96 }}>{ok ? '✓ コピーしました' : `📋 ${label}`}</button>;
}
