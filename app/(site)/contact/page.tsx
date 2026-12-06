import type { Metadata } from 'next';
import Link from 'next/link';
import ContactForm from '@/components/ContactForm';
import { CONTACT_TOPICS, OFFICIAL_TOPIC } from '@/lib/inquiry';
import { one } from '@/lib/db';
import { redirectedSlug } from '@/lib/queries';

export const dynamic = 'force-dynamic';
// ガイドマップを送ってもらったときに、その場で AI が読み取るため（30秒ほどかかる）
export const maxDuration = 60;
export const metadata: Metadata = { title: 'お問い合わせ・掲載停止の申請', robots: { index: false } };

export default async function ContactPage({ searchParams }: { searchParams: Promise<{ type?: string; event?: string; topic?: string; guide?: string; official?: string }> }) {
  const sp = await searchParams;
  const slug = sp.event?.slice(0, 120);
  const event = slug
    ? await one<{ slug: string; name: string }>('SELECT slug, name FROM events WHERE slug = $1', [slug])
      ?? await redirectedSlug(slug).then((s) => (s ? one<{ slug: string; name: string }>('SELECT slug, name FROM events WHERE slug = $1', [s]) : undefined))
    : undefined;
  // 掲載停止の申請は、イベントが分かっていなくても選べる（その場合はフォームでイベントのページのURLを入れてもらう）
  const kind = sp.type === 'removal' ? 'removal' : 'contact';
  // 詳細ページの「ガイドマップを知っていたら」から来た（ガイドマップの項目だけ出す）
  const guideOnly = sp.guide === '1' && kind === 'contact';
  // 「公認のご相談」から来た（公認ページのご相談だけを出す・ほかの種類や案内は出さない・2026-12）
  const officialOnly = kind === 'contact' && (sp.official === '1' || sp.topic === OFFICIAL_TOPIC);
  const href = (t: 'contact' | 'removal') => `/contact?${new URLSearchParams({ ...(t === 'removal' ? { type: 'removal' } : {}), ...(event ? { event: event.slug } : {}) })}`;

  if (officialOnly) {
    return (
      <div className="container" style={{ maxWidth: 640, paddingTop: 16 }}>
        <h1 className="page-title" style={{ fontSize: 24 }}>公認ページのご相談</h1>
        <p className="muted small">
          主催者・運営の方からのご相談を受け付けています。<strong>導入費・利用料は無料</strong>（現在）で、お申し込みから最短その日のうちに使えます。
          公認ページになると、写真の左上に「公認」の印が付き、スタッフの方がご自分の携帯から臨時駐車場などのいまの状況を入力できます（ログイン不要・QRコードで配布）。
          くわしくは<Link href="/about#official" style={{ textDecoration: 'underline' }}>公認ページについて</Link>をご覧ください。
        </p>
        <div className="panel"><ContactForm kind="contact" event={event ?? undefined} onlyOfficial /></div>
      </div>
    );
  }

  return (
    <div className="container" style={{ maxWidth: 640, paddingTop: 16 }}>
      <h1 className="page-title" style={{ fontSize: 24 }}>{kind === 'removal' ? '掲載停止の申請' : '運営へのお問い合わせ'}</h1>
      <nav className="chips" aria-label="お問い合わせの種類" style={{ padding: '0 0 10px', margin: 0 }}>
        <Link className={`chip ${kind === 'contact' ? 'active' : ''}`} href={href('contact')} replace>お問い合わせ・訂正</Link>
        <Link className={`chip ${kind === 'removal' ? 'active' : ''}`} href={href('removal')} replace>掲載停止の申請</Link>
      </nav>
      {kind === 'contact' && !guideOnly && (
        <p className="muted small" style={{ margin: '0 0 12px' }}>
          地域のお店・企業との協賛や掲載のご相談は、下の入力欄で「スポンサー・協賛のご相談」を選んでください。
          募集の内容は<Link href="/sponsor">協賛・掲載パートナー募集のページ</Link>をご覧ください（構想の段階で、料金などは未定です）。
        </p>
      )}
      {kind === 'removal' ? (
        <p className="muted small">
          このイベントの掲載（イベント情報・会場マップ・現地の投稿）の停止を申請できます。内容を確認のうえ、速やかに対応します。
        </p>
      ) : (
        <p className="muted small">
          掲載内容の訂正、掲載してほしいイベント、サイトの不具合などはこちらからお送りください。
          イベントの掲載停止をご希望の場合は、上の<Link href={href('removal')} style={{ textDecoration: 'underline' }}>「掲載停止の申請」</Link>からお手続きください。
        </p>
      )}
      <div className="panel"><ContactForm key={kind} kind={kind} event={event ?? undefined} onlyGuide={guideOnly} topic={kind === 'contact' && (CONTACT_TOPICS as readonly string[]).includes(sp.topic ?? '') ? sp.topic : undefined} /></div>
      <p className="small" style={{ marginTop: 16 }}><Link href="/about" style={{ textDecoration: 'underline' }}>このサイトについて</Link></p>
    </div>
  );
}
