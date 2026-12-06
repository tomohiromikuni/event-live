import type { Metadata } from 'next';
import Link from 'next/link';
import { SITE_NAME } from '@/lib/site';

export const metadata: Metadata = { title: 'プライバシーポリシー', description: `${SITE_NAME}（イベナウ！）での情報の取り扱いについてです。` };

/** プライバシーポリシー（実際の作りに合わせて書く。作りを変えたらここも直す） */
export default function Privacy() {
  return (
    <div className="container prose" style={{ maxWidth: 820 }}>
      <h1 className="page-title">プライバシーポリシー</h1>
      <p className="small muted">制定日：2026年11月26日（2026年11月29日 アクセス解析について追記・2026年12月4日 端末への控えについて追記）</p>
      <p>{SITE_NAME}（イベナウ！。以下「本サービス」）は、利用される方の情報を次のとおり取り扱います。本サービスは会員登録がなく、氏名などを集めることを目的としていません。</p>

      <h2>1. 集める情報と使い道</h2>
      <ul>
        <li><strong>ブラウザごとの匿名ID（Cookie）</strong>：連続投稿の制限、「あなたの投稿」「貢献実績」の表示、閲覧数の集計に使います。氏名などとは結びつけません。</li>
        <li><strong>IPアドレス</strong>：そのままは保存せず、元に戻せない形（ハッシュ）に変えて、不正な大量投稿の防止にだけ使います。</li>
        <li><strong>投稿の内容と時刻</strong>：本サービス上で公開します（匿名）。</li>
        <li><strong>位置情報</strong>：「現在地」の表示や近い順の並べ替えは、お使いの端末の中だけで計算し、送信・保存しません。例外として「地図にないトイレ・駐車場を報告」を使ったときだけ、その1回の位置を「施設の場所」として保存します（誰がどこにいたかとしては記録しません）。</li>
        <li><strong>お問い合わせの内容</strong>：お名前（任意）・メールアドレス・内容を、お問い合わせへの対応のためにだけ使います。</li>
        <li><strong>送っていただいたガイドマップ</strong>：その場で地図への読み取りにだけ使い、画像そのものは保存しません。</li>
        <li><strong>公認ページの現地スタッフの入力</strong>：主催者のスタッフの方が専用のリンクから入力した状況と時刻だけを保存・公開します。入力した方のお名前・端末・IPアドレスは保存しません。</li>
        <li><strong>お気に入り</strong>：お使いのブラウザの中にだけ保存し、本サービスには送信されません。</li>
        <li><strong>電波が弱いときのための控え</strong>：最近見たイベントのページ（12ページまで）と最新の状況、電波が弱くて送れなかった投稿（10分まで）を、お使いのブラウザの中にだけ控えます。控えたページは電波が弱いときの表示に、送れなかった投稿は電波が戻ったときの送信にだけ使います。ブラウザの設定でサイトのデータを消すと消えます。</li>
      </ul>

      <h2>2. 外部のサービス</h2>
      <p>本サービスは、運営のために次の外部サービスを利用しています。</p>
      <ul>
        <li>サイトの配信・データの保存（Vercel、Neon）</li>
        <li>アクセス解析（Google アナリティクス 4）：見られたページや使われている端末の種類などを、個人を特定しない形で集計し、サイトの改善に使います。Cookie を使います。投稿の内容・位置情報は送りません。Google による情報の扱いは <a href="https://policies.google.com/technologies/partner-sites?hl=ja" target="_blank" rel="noopener noreferrer">Google のポリシー</a> をご覧ください。計測を止めたいときは、ブラウザの設定で Cookie を拒否するか、<a href="https://tools.google.com/dlpage/gaoptout?hl=ja" target="_blank" rel="noopener noreferrer">Google アナリティクス オプトアウト アドオン</a> をお使いください。</li>
        <li>会場の写真の表示（Wikimedia Commons。写真を表示すると、お使いのブラウザから Wikimedia のサーバーに通信が発生します）</li>
        <li>地図の表示（国土地理院の地理院タイル。地図を表示すると、お使いのブラウザから地理院タイルの配信元に通信が発生します）</li>
        <li>お問い合わせの通知メール（Resend）</li>
        <li>イベント情報の翻訳・ガイドマップの読み取り（Anthropic の AI。送っていただいたガイドマップの画像は読み取りのために送信されます）</li>
      </ul>
      <p>X・LINE への共有ボタンや Google マップへのリンクを押すと、それぞれのサービスのページが開きます。そちらでの情報の扱いは各サービスの方針によります。</p>

      <h2>3. 第三者への提供</h2>
      <p>法令に基づく場合を除き、集めた情報を本人の同意なく第三者に提供しません。</p>

      <h2>4. 変更・お問い合わせ</h2>
      <p>この方針は必要に応じて変更し、このページでお知らせします。情報の取り扱いについてのお問い合わせは、<Link href="/contact">お問い合わせフォーム</Link>からお送りください。</p>
      <p className="small">関連：<Link href="/terms">利用規約</Link>／<Link href="/about">イベナウ！について</Link></p>
    </div>
  );
}
