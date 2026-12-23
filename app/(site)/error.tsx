'use client';

/** ページを出せなかったとき（データベースにつながらないなど）の案内（2026-12） */
export default function SiteError() {
  return (
    <div className="container" style={{ padding: '48px 16px', textAlign: 'center' }}>
      <h1 style={{ fontSize: 22 }}>ただいまページを表示できません</h1>
      <p>ご不便をおかけしています。少し時間をおいてから、もう一度お試しください。</p>
      <p className="muted small">This page is temporarily unavailable. Please try again later.</p>
      <button type="button" className="btn" onClick={() => location.reload()}>もう一度開く</button>
    </div>
  );
}
