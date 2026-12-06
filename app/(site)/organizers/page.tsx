import type { Metadata } from 'next';
import Link from 'next/link';
import { SITE_NAME } from '@/lib/site';

export const metadata: Metadata = {
  title: '主催者・関係者の方へ',
  description: `${SITE_NAME}（イベナウ！）を主催者・会場の方が使う方法。まだ載っていないイベントの掲載、QRコードの配布、掲載の訂正・停止、公認ページ（駐車場の現地スタッフ入力・駐車場だけの表示）について。導入費・利用料は無料（現在）。`,
};

/** 主催者・関係者向けの案内（運営者の依頼 2026-12：「このサイトについて」から分けた）。実際の作りと違うことは書かない */
export default function Organizers() {
  return (
    <div className="container prose" style={{ maxWidth: 820 }}>
      <h1 className="page-title">主催者・関係者の方へ</h1>
      <p>{SITE_NAME}は非公式のサービスですが、<strong>自由に使ってください。</strong>掲載・QRコード・公認ページの費用はかかりません（現在）。</p>

      <section className="section">
        <h2>QRコードを配れます</h2>
        <p>各イベントのページの「主催者・関係者の方へ」から、ページのQRコードを作れます。チラシ・看板・公式サイトにそのまま載せていただけます。</p>
      </section>

      {/* まだ載っていないイベントの掲載（運営者の依頼 2026-12）。実際は運営が「掲載してほしいイベント」の問い合わせを見て手で登録する */}
      <section className="section" id="add" style={{ scrollMarginTop: 70 }}>
        <h2>まだ載っていないイベントも掲載できます</h2>
        <p><strong>開催場所（会場の住所・場所の名前）</strong>か<strong>ガイドマップ（会場図）</strong>が分かれば、イベナウに載っていないイベントも掲載できます。費用はかかりません。</p>
        <ul>
          <li>お知らせいただくもの：イベント名・開催日・開催場所・公式サイト（あれば）・ガイドマップのURL（あれば）</li>
          <li>会場の近くの駐車場・トイレを地図にまとめ、当日は来場者の「いまの混み具合」が見られるページにします。</li>
          <li>掲載したあとは、イベントのページからガイドマップの画像・PDFも送れます（地図に反映し、画像は保存しません）。</li>
        </ul>
        <p className="small muted">駐車場・トイレが混み合うほど人が集まるイベントが対象です（展示・講座や、町内会などの小さな行事は対象外です）。</p>
        <p><Link className="btn" href={`/contact?topic=${encodeURIComponent('掲載してほしいイベント')}`}>掲載を依頼する</Link></p>
      </section>

      <section className="section" id="official" style={{ scrollMarginTop: 70 }}>
        <h2>公認ページにできます</h2>
        <p>主催者・運営の方からの申請があれば、<strong>公認ページ</strong>として表示できます。</p>
        {/* 絵は画面を簡単に描いたもの（写真・実在のイベントではない） */}
        <figure className="ofc-fig">
          <div className="ofc-hero" aria-hidden="true">
            <span className="ofc-fw ofc-fw1" /><span className="ofc-fw ofc-fw2" />
            <span className="ofc-badge">✓ 公認</span>
            <span className="ofc-name">○○花火大会<span className="ofc-chip">公認</span></span>
          </div>
          <figcaption>ページの上に「公認」の印が付きます</figcaption>
        </figure>
        <figure className="ofc-fig">
          <div className="ofc-staff" aria-hidden="true">
            <div className="ofc-who"><b>現地スタッフ</b>3分前に更新</div>
            <div className="ofc-big">第1臨時駐車場 <span className="ofc-lv">残りわずか</span></div>
            <div className="ofc-sub">→ 第2臨時駐車場へご案内中</div>
          </div>
          <figcaption>スタッフの方が<strong>ご自分の携帯から</strong>、<br />臨時駐車場などのいまの状況を投稿できます<br />（ログイン不要・QRコードで配布）</figcaption>
        </figure>
        <p className="ofc-quick" style={{ background: '#eff4ff' }}><strong>駐車場だけの表示にもできます。</strong>トイレやシャトルバスの表示を外し、駐車場の情報だけのページにできます。</p>
        <p className="ofc-quick"><strong>すぐに導入できます。導入費・利用料は無料</strong>（現在）。お申し込みから<strong>最短その日のうち</strong>に使えます。スタッフの方は、ふだんお使いの携帯でQRコードを読むだけで投稿できます（アプリ・ログインは不要）。</p>
        <p className="small">絵はイメージです。</p>
        <p><Link className="btn" href="/contact?official=1">公認の申請・相談をする</Link></p>
      </section>

      <section className="section" id="stop" style={{ scrollMarginTop: 70 }}>
        <h2>訂正・掲載の停止</h2>
        <p>掲載内容の誤り・掲載の停止のご希望には、確認のうえ速やかに対応します。停止は各イベントのページ下部の<strong>「掲載停止を申請する」</strong>から、訂正などは<Link href="/contact">お問い合わせフォーム</Link>からお送りください。</p>
        <p className="small">公式のガイドマップ（会場図）をお持ちでしたら、イベントのページの「公式のガイドマップを知っていたら教えてください」から送れます。地図に反映し、画像は保存しません。</p>
      </section>

      <p className="small">関連：<Link href="/about">イベナウ！について</Link>（個人情報・運営会社など）／<Link href="/terms">利用規約</Link></p>
    </div>
  );
}
