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
    ? await one<{ slug: string; name: string; start_date: string; end_date: string; prefecture: string; city: string; lat: number; lng: number }>('SELECT slug, name, start_date, end_date, prefecture, city, lat, lng FROM events WHERE slug = $1', [slug])
      ?? await redirectedSlug(slug).then((s) => (s ? one<{ slug: string; name: string; start_date: string; end_date: string; prefecture: string; city: string; lat: number; lng: number }>('SELECT slug, name, start_date, end_date, prefecture, city, lat, lng FROM events WHERE slug = $1', [s]) : undefined))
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
        <p className="muted small" style={{ marginTop: 0 }}>主催者・運営の方からのご相談を受け付けています。<strong>導入費・利用料は無料</strong>（現在）で、お申し込みから<strong>最短その日のうち</strong>に使えます。</p>
        {/* 公認になるとできること（ご相談の前に一通り見てもらう・運営者の依頼 2026-12） */}
        <section className="ofc-can" aria-labelledby="ofc-can-h">
          <h2 id="ofc-can-h">公認になるとできること</h2>
          <ol>
            <li><b>✓「公認」の印が付きます</b><span>イベントのページの写真の左上とイベント名の横に「公認」と出ます。主催者の方への「非公式です」の案内も出なくなります。</span></li>
            <li><b>📱 スタッフの方が、ご自分の携帯から入力できます</b><span>臨時駐車場・シャトルバス乗り場のいまの状況を、選ぶだけで入力できます。アプリ・ログインは不要で、お渡しするQRコードを読むだけです。</span></li>
            <li><b>🅿️ 細かい状況まで伝えられます</b><span>駐車場は「空きあり（ほぼ空・半分くらい）／残りわずか／満車／閉鎖／開場前」、入口の車の列、ほかの臨時駐車場やシャトルバスへのご案内。乗り場は何本待ちか。</span></li>
            <li><b>🅿️ 駐車場だけの表示にもできます</b><span>ご要望に合わせて、トイレやシャトルバスの表示を外し、駐車場の情報だけのページにできます。表示する内容はご相談ください。</span></li>
            <li><b>🔵 来場者に「現地スタッフ」の情報として目立って出ます</b><span>来場者の投稿とは分けて、青い札と更新時刻つきで出ます。30分たつと薄くなり、3時間で消えるので、古い情報が残りません。</span></li>
            <li><b>🔒 安心して配れます</b><span>QRコードはいつでも作り直し・停止ができ、開催が終わると自動で使えなくなります。スタッフの方のお名前などはお預かりしません。</span></li>
            <li><b>🔳 ページのQRコードもこれまでどおり</b><span>チラシ・看板・公式サイトに、イベントのページのQRコードを自由に載せていただけます。</span></li>
          </ol>
          <figure className="ofc-fig" style={{ margin: '4px 0 0' }}>
            <div className="ofc-staff" aria-hidden="true">
              <div className="ofc-who"><b>現地スタッフ</b>更新：3分前</div>
              <div className="ofc-big">第1臨時駐車場 <span className="ofc-lv">残りわずか</span></div>
              <div className="ofc-sub">→ 第2臨時駐車場へご案内中</div>
            </div>
            <figcaption>来場者にはこのように表示されます（イメージ）</figcaption>
          </figure>
          <h3>ご相談から使い始めるまで</h3>
          <p className="ofc-flow"><span>① 下のフォームで送信</span><span>② 運営から返信・確認</span><span>③ 公認ページに切り替え、スタッフ用のQRコードをお送りします</span></p>
          <p className="muted small" style={{ margin: '6px 0 0' }}>くわしくは<Link href="/organizers#official" style={{ textDecoration: 'underline' }}>公認ページについて</Link>をご覧ください。</p>
        </section>
        <h2 className="ofc-form-h">ご相談フォーム</h2>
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
          掲載内容の訂正、開催場所の修正、掲載してほしいイベント、サイトの不具合などはこちらからお送りください。
          イベントの掲載停止をご希望の場合は、上の<Link href={href('removal')} style={{ textDecoration: 'underline' }}>「掲載停止の申請」</Link>からお手続きください。
        </p>
      )}
      <div className="panel"><ContactForm key={kind} kind={kind} event={event ?? undefined} onlyGuide={guideOnly} topic={kind === 'contact' && (CONTACT_TOPICS as readonly string[]).includes(sp.topic ?? '') ? sp.topic : undefined} /></div>
      <p className="small" style={{ marginTop: 16 }}><Link href="/about" style={{ textDecoration: 'underline' }}>このサイトについて</Link></p>
    </div>
  );
}
