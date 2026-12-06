import type { Metadata } from 'next';
import Link from 'next/link';
import { SITE_NAME, UNOFFICIAL } from '@/lib/site';

export const metadata: Metadata = { title: 'このサイトについて', description: 'イベナウ！（EVENOW）は、イベント会場の駐車場・トイレ・シャトルバスの混雑を来場者どうしで共有する、主催者とは関係のない非公式の情報サービスです。運営者・情報の出どころ・写真の出典について。' };

import { THEMES } from '@/lib/themes';

export default function About() {
  return (
    <div className="container prose" style={{ maxWidth: 820 }}>
      <h1 className="page-title">このサイトについて</h1>
      {UNOFFICIAL && (
        <div className="banner unofficial">
          <span className="banner-label">非公式</span><span><strong>{SITE_NAME}は非公式のサービスです。</strong>掲載している各イベントの主催者・運営団体・会場・自治体とは一切関係がなく、承認や提携も受けていません。</span>
        </div>
      )}
      <section className="section">
        <h2>サービスの内容</h2>
        <p>全国のイベントの公開情報をまとめ、来場者が会場の混雑・待ち時間・駐車場などの状況を匿名で投稿・共有できるサービスです。</p>
        <ul>
          <li>イベントの基本情報は公開されている情報をもとに掲載しています。情報元と確認日は各ページに記載しています。</li>
          <li>開催日時・中止・入場条件などは変更される場合があります。<strong>必ず公式サイトで最新情報をご確認ください。</strong></li>
          <li>会場マップは独自に作成したもので、公式の案内図ではありません。施設の位置は目安です。</li>
          <li>現地の状況は来場者の投稿で、正確性は保証されません。現地では係員・警備員の指示に従ってください。</li>
          <li>公式マップ・写真・ロゴなどは、権利者の許諾なく掲載しません。</li>
        </ul>
      </section>
      <section className="section">
        <h2>主催者・関係者の方へ</h2>
        <p>このサイトは、<strong>自由に使ってください。</strong>各イベントのページのQRコードを、チラシや看板、公式サイトに載せていただけます（イベントのページの「主催者・関係者の方へ」から作れます）。</p>
        <p>公式のガイドマップ（会場図）をお持ちでしたら、ご送付ください。地図に反映し、ページに登録します。</p>
        <p>掲載内容の誤り、掲載の停止をご希望の場合はご連絡ください。確認のうえ速やかに対応します。</p>
        <p className="small">
          掲載の停止は、各イベントのページ下部にある<strong>「掲載停止を申請する」</strong>からお手続きください。
          訂正やそのほかのご連絡は、お問い合わせフォームからお送りください。
        </p>
      </section>
      <section className="section" id="official" style={{ scrollMarginTop: 70 }}>
        <h2>公認ページにできます</h2>
        <p>イベナウは非公式のサービスですが、主催者・運営の方からの申請があれば、<strong>公認ページ</strong>として表示することも可能です。</p>
        {/* 絵は画面を簡単に描いたもの（写真・実在のイベントではない）。仕組みは申請が来てから作る＝docs/FUTURE_VISION.md */}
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
        <p className="ofc-quick"><strong>すぐに導入できます。導入費・利用料は無料</strong>（現在）。お申し込みから<strong>最短その日のうち</strong>に使えます。スタッフの方は、<strong>ふだんお使いの携帯（スマートフォン）</strong>でQRコードを読むだけで投稿できます（アプリ・ログインは不要）。</p>
        <p className="small">絵はイメージです。お気軽にお問い合わせください。</p>
        <p><Link className="btn" href="/contact?official=1">公認の申請・相談をする</Link></p>
      </section>
      <section className="section">
        <h2>投稿について</h2>
        <p>投稿はログイン不要・匿名です。連続投稿の制限を設けており、不適切な投稿は運営が確認して非表示・削除することがあります。
          IPアドレスはそのまま保存せず、不正対策のために変換した値のみを保存しています。</p>
      </section>
      <section className="section" id="operator" style={{ scrollMarginTop: 70 }}>
        <h2>運営情報</h2>
        <ul>
          <li>サービス名：{SITE_NAME}（イベナウ！）</li>
          <li>運営：イベナウ！運営（個人で運営しています）</li>
          <li>連絡先：<Link href="/contact">お問い合わせフォーム</Link>（メールアドレスは迷惑メール対策のため掲載していません）</li>
          <li><Link href="/terms">利用規約</Link>／<Link href="/privacy">プライバシーポリシー</Link></li>
        </ul>
      </section>
      <section className="section" id="photo-credits" style={{ scrollMarginTop: 70 }}>
        <h2>写真のクレジット</h2>
        <p className="small">イベントのページや一覧の写真は、テーマごとの<strong>イメージ写真</strong>です（実際のイベントの写真ではありません）。
          すべて Wikimedia Commons の写真を、横長・正方形に切り抜いて縮小して使っています。</p>
        <ul className="small credit-list">
          {Object.values(THEMES).map((t) => (
            <li key={t.key}>
              <strong>{t.label}</strong>：{t.credit
                ? <>写真 <a href={t.credit.page} target="_blank" rel="noopener noreferrer">{t.credit.artist}</a>（{t.credit.license}）</>
                : 'パブリックドメイン／CC0（クレジット表記不要）'}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
