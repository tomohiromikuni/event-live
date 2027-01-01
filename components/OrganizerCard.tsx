'use client';
import Ico from '@/components/Ico';
import { useState } from 'react';
import QRCode from 'qrcode';

/**
 * 主催者・関係者向けの案内（開催概要の下・2026-12）。
 * QRコードはブラウザの中で作る（外部のサービスも、サーバーも使わない）。個人情報は扱わない。
 * 「自由に使ってください」は、チラシ・看板・公式サイトに載せてよいという意味。掲載の承認や提携ではない。
 */
export default function OrganizerCard({ url, name, slug, official = false }: { url: string; name: string; slug: string; official?: boolean }) {
  const [src, setSrc] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function make() {
    setBusy(true);
    try { setSrc(await QRCode.toDataURL(url, { width: 360, margin: 2, errorCorrectionLevel: 'M' })); }
    finally { setBusy(false); }
  }
  return (
    <section className="organizer-card" aria-label="主催者・関係者の方へ">
      <h3><Ico n="organizer" /> 主催者・関係者の方へ</h3>
      <p>このページは<strong>自由に使ってください。</strong>チラシ・看板・公式サイトにQRコードを載せられます。</p>
      <p className="org-lang">🌐 英語・中国語・韓国語・ベトナム語のページも<strong>自動で</strong>できます（翻訳の手間はかかりません）。</p>
      <div className="org-qr">
        {src ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt={`${name}のページのQRコード`} width={150} height={150} />
            <a className="btn small" href={src} download={`evenow-qr-${name.slice(0, 20)}.png`}>画像を保存</a>
          </>
        ) : (
          <button type="button" className="btn small" onClick={make} disabled={busy}>{busy ? '作っています…' : 'QRコードを作る'}</button>
        )}
      </div>
      {/* 会場に貼る A4 ポスター（QR入り・印刷用のページ・2026-12） */}
      <p className="org-poster"><a className="btn small" href={`/poster/${slug}`} target="_blank" rel="noopener">🖨️ 会場に貼るポスター（A4）を印刷</a></p>
      {/* 公認ページでは「非公式です」の案内を出さない（2026-12） */}
      {official ? (
        <div className="org-note">
          <p>このページは主催者の申請による公認ページです。現地スタッフ用のQRコードの作り直しなどは、運営にご連絡ください。</p>
        </div>
      ) : (
        <div className="org-note">
          <p>イベナウは非公式です。主催者の申請で公認ページにできます。お気軽にご相談ください。</p>
          <a className="btn small" href={`/contact?${new URLSearchParams({ official: '1', event: slug })}`}>公認のご相談（このイベント）</a>
        </div>
      )}
    </section>
  );
}
