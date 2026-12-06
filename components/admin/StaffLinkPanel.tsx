'use client';
import { useState } from 'react';
import QRCode from 'qrcode';

/** 管理画面：現地スタッフ用リンクの表示・コピー・QRコード（QRはブラウザの中で作る） */
export default function StaffLinkPanel({ url, name }: { url: string; name: string }) {
  const [src, setSrc] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  return (
    <div style={{ marginTop: 6 }}>
      <input readOnly value={url} onFocus={(e) => e.currentTarget.select()} style={{ width: '100%', fontSize: 12 }} />
      <div style={{ display: 'flex', gap: 8, marginTop: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        <button type="button" className="btn sm ghost" onClick={async () => { try { await navigator.clipboard.writeText(url); setCopied(true); } catch { /* 無視 */ } }}>{copied ? 'コピーしました' : 'リンクをコピー'}</button>
        {!src && <button type="button" className="btn sm ghost" onClick={async () => setSrc(await QRCode.toDataURL(url, { width: 480, margin: 2, errorCorrectionLevel: 'M' }))}>QRコードを作る</button>}
        <a className="btn sm ghost" href={url} target="_blank" rel="noopener noreferrer">入力画面を開く ↗</a>
      </div>
      {src && (
        <div style={{ marginTop: 8 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt="現地スタッフ用のQRコード" width={180} height={180} />
          <div><a className="btn sm" href={src} download={`evenow-staff-qr-${name.slice(0, 20)}.png`}>QRコードを保存</a></div>
        </div>
      )}
    </div>
  );
}
