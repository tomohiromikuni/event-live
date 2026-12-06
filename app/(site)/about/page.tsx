import type { Metadata } from 'next';
import Link from 'next/link';
import { SITE_NAME, UNOFFICIAL } from '@/lib/site';

export const metadata: Metadata = { title: 'このサイトについて', description: 'イベナウ！（EVENOW）は、イベント会場の駐車場・トイレ・シャトルバスの混雑を来場者どうしで共有する、主催者とは関係のない非公式の情報サービスです。個人情報を集めない作り・運営会社（ワイドリンク株式会社）について。' };

import { THEMES } from '@/lib/themes';

export default function About() {
  return (
    <div className="container prose" style={{ maxWidth: 820 }}>
      <h1 className="page-title">このサイトについて</h1>
      {UNOFFICIAL && (
        <div className="banner unofficial">
          <span className="banner-label">非公式</span><span><strong>{SITE_NAME}は非公式のサービスです。</strong>掲載している各イベントの主催者・運営団体・会場・自治体とは関係がなく、承認や提携も受けていません（主催者の申請による<Link href="/organizers#official">公認ページ</Link>を除く）。</span>
        </div>
      )}
      <section className="section">
        <h2>どんなサービス？</h2>
        <p>全国のイベント会場の駐車場・トイレ・シャトルバスの場所と、来場者が匿名で投稿する「いまの混み具合」を見られるサービスです。</p>
        <ul>
          <li>イベントの情報は公開されている情報をもとにしています。開催日時・中止・交通規制などは変わることがあるため、<strong>必ず公式サイトでご確認ください。</strong></li>
          <li>会場マップは独自に作成したもので、施設の位置は目安です。現地の状況は来場者の投稿で、正確性は保証されません。現地では係員・警備員の指示に従ってください。</li>
        </ul>
      </section>
      {/* 安心して使ってもらうための約束（運営者の依頼 2026-12）。実際の作りと違うことは書かない */}
      <section className="section" id="safety" style={{ scrollMarginTop: 70 }}>
        <h2>安心してお使いいただくために</h2>
        <ul className="trust-list">
          <li><b>🙈 個人情報はいただきません</b><span>会員登録・ログインはなく、投稿は匿名です。お名前・メールアドレス・電話番号はお聞きしません。残るのは「選んだ項目」と「時刻」だけです（お問い合わせのときだけ、返信用のメールアドレスをお聞きします）。</span></li>
          <li><b>🔐 漏れて困る情報は、そもそも持ちません</b><span>現在地は端末の中だけで使い、送信・保存しません（「地図にないトイレ・駐車場を報告」のときだけ、その場所を施設として保存）。IPアドレスは元に戻せない形に変えて保存し、お気に入りは端末の中だけです。</span></li>
          <li><b>✍️ 自由に書き込める欄はありません</b><span>投稿は選択肢を選ぶだけなので、悪口・個人の書き込み・写真は載りません。連続投稿は制限し、不適切な投稿は運営が非表示にします。</span></li>
          <li><b>📄 公開されている事実だけを載せます</b><span>分からないことは推測で埋めず「未確認」と表示します。公式のガイドマップ・写真・ロゴは許諾なく掲載しません。</span></li>
          <li><b>🛑 掲載はすぐに止めます</b><span>主催者・会場の方からのご依頼で、確認のうえ速やかに停止・訂正します。</span></li>
        </ul>
      </section>
      <section className="section">
        <h2>主催者・関係者の方へ</h2>
        <p>QRコードの配布、掲載の訂正・停止、<strong>公認ページ</strong>（現地スタッフの入力・駐車場だけの表示）については、別のページにまとめています。費用はかかりません（現在）。</p>
        <p><Link className="btn" href="/organizers">主催者・関係者の方へ →</Link></p>
      </section>
      <section className="section" id="operator" style={{ scrollMarginTop: 70 }}>
        <h2>運営情報</h2>
        <ul>
          <li>サービス名：{SITE_NAME}（イベナウ！）</li>
          <li>運営会社：ワイドリンク株式会社（秋田県北秋田市）</li>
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
