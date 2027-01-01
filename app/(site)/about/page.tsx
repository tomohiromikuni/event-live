import type { Metadata } from 'next';
import Link from 'next/link';
import { SITE_NAME, UNOFFICIAL } from '@/lib/site';

export const metadata: Metadata = { alternates: { canonical: '/about' }, title: { absolute: 'イベナウ！について（EVENOW）【非公式】' }, description: 'イベナウ！（EVENOW）は、イベント会場の駐車場・トイレ・シャトルバスの混雑を来場者どうしで共有する、主催者とは関係のない非公式の情報サービスです。個人情報を集めない作り・運営会社（Wide Link株式会社）について。' };

import { THEMES } from '@/lib/themes';

export default function About() {
  return (
    <div className="container prose" style={{ maxWidth: 820 }}>
      <h1 className="page-title">イベナウ！について</h1>
      {UNOFFICIAL && (
        <div className="banner unofficial">
          <span className="banner-label">非公式</span><span><strong>イベナウ！は非公式のサービスです。</strong>各イベントの主催者・会場・自治体とは関係がありません（<Link href="/organizers#official">公認ページ</Link>を除く）。</span>
        </div>
      )}
      <section className="section">
        <h2>どんなサービス？</h2>
        <p>ライブ会場の入場・グッズ・トイレの列や終演後の混雑と、祭り・花火などの駐車場・トイレの場所・混み具合を、来場者の匿名の投稿で知らせ合うサイトです。</p>
        <ul>
          <li>情報は公開されているものから作っています。日時・中止・交通規制は変わることがあるため、<strong>公式サイトでご確認ください。</strong></li>
          <li>地図の位置は目安、混み具合は来場者の投稿です。現地では係員の指示に従ってください。</li>
        </ul>
      </section>
      {/* 安心して使ってもらうための約束（運営者の依頼 2026-12）。実際の作りと違うことは書かない */}
      <section className="section" id="safety" style={{ scrollMarginTop: 70 }}>
        <h2>安心してお使いいただくために</h2>
        <ul className="trust-list">
          <li><b>🙈 個人情報はいただきません</b><span>登録・ログインはなく、投稿は匿名です。残るのは「選んだ項目」と「時刻」、書いた場合の「ひとこと」だけです（メールアドレスはお問い合わせの返信用だけ）。</span></li>
          <li><b>🔐 漏れて困る情報は、そもそも持ちません</b><span>現在地は端末の中だけで使います（「地図にない場所を報告」のときだけ、その場所を保存）。IPアドレスは元に戻せない形で保存し、お気に入りは端末の中だけです。</span></li>
          <li><b>✍️ 来場者が書いた文章は載りません</b><span>来場者の投稿は選ぶだけなので、悪口や写真は載りません（例外は売り切れの商品名だけで、悪口や宣伝は自動で断り、「誤った情報」が集まると消えます。「知りたい情報」のひとことは運営だけが読みます）。連続投稿は制限し、不適切な投稿は非表示にします。</span></li>
          <li><b>📄 公開されている事実だけを載せます</b><span>分からないことは「未確認」と表示します。公式のガイドマップ・写真・ロゴは載せません。</span></li>
          <li><b>🛑 掲載はすぐに止めます</b><span>主催者・会場の方のご依頼で、速やかに停止・訂正します。</span></li>
        </ul>
      </section>
      <section className="section">
        <h2>主催者・関係者の方へ</h2>
        <p>QRコード・掲載の依頼・<strong>公認ページ</strong>・訂正と停止は、こちらにまとめています。</p>
        <p><Link className="btn" href="/organizers">くわしく見る →</Link></p>
      </section>
      <section className="section" id="operator" style={{ scrollMarginTop: 70 }}>
        <h2>運営情報</h2>
        <ul>
          <li>サービス名：イベナウ！（{SITE_NAME}）</li>
          <li>運営会社：<a href="https://wide-link.net" target="_blank" rel="noopener">Wide Link株式会社</a>（秋田県北秋田市）</li>
          <li>連絡先：<Link href="/contact">お問い合わせフォーム</Link></li>
          <li><Link href="/terms">利用規約</Link>／<Link href="/privacy">プライバシーポリシー</Link></li>
        </ul>
      </section>
      <section className="section" id="photo-credits" style={{ scrollMarginTop: 70 }}>
        <h2>写真のクレジット</h2>
        <p className="small">ページ上部の写真は<strong>イメージ</strong>です（Wikimedia Commons の写真を切り抜き・縮小）。</p>
        <ul className="small credit-list">
          {Object.values(THEMES).map((t) => (
            <li key={t.key}>
              <strong>{t.label}</strong>：{t.own ? 'イベナウ！で描いた絵' : t.credit
                ? <>写真 <a href={t.credit.page} target="_blank" rel="noopener noreferrer">{t.credit.artist}</a>（{t.credit.license}）</>
                : 'パブリックドメイン／CC0（クレジット表記不要）'}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
