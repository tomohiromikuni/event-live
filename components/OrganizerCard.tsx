'use client';
import { useState } from 'react';
import QRCode from 'qrcode';

/**
 * 主催者・関係者向けの案内（開催概要の下・2026-12）。
 * QRコードはブラウザの中で作る（外部のサービスも、サーバーも使わない）。個人情報は扱わない。
 * 「自由に使ってください」は、チラシ・看板・公式サイトに載せてよいという意味。掲載の承認や提携ではない。
 */
export default function OrganizerCard({ url, name, slug }: { url: string; name: string; slug: string }) {
  const [src, setSrc] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function make() {
    setBusy(true);
    try { setSrc(await QRCode.toDataURL(url, { width: 360, margin: 2, errorCorrectionLevel: 'M' })); }
    finally { setBusy(false); }
  }
  return (
    <section className="organizer-card" aria-label="主催者・関係者の方へ">
      <h3>主催者・関係者の方へ</h3>
      <p>このイベントのページは、<strong>自由に使ってください。</strong>チラシや看板、公式サイトに、下のQRコードを載せていただけます。</p>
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
      <p>公式のガイドマップ（会場図）をお持ちでしたら、ご送付ください。地図に反映し、ページに登録します。</p>
      <div className="org-note">
        <p>イベナウは非公式のサービスです。承認や提携は受けていません。運営からの申請があれば、公認ページとして表示することも可能です。</p>
        <p>お気軽にお問い合わせください。</p>
        <a className="btn small" href={`/contact?${new URLSearchParams({ event: slug, topic: '公認ページのご相談（運営からの申請）' })}`}>公認のご相談（このイベント）</a>
      </div>
    </section>
  );
}
