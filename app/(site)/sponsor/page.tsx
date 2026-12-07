import type { Metadata } from 'next';
import Link from 'next/link';
import { SITE_NAME } from '@/lib/site';

export const metadata: Metadata = { alternates: { canonical: '/sponsor' },
  title: '協賛・掲載パートナー募集',
  description: 'イベナウ！（非公式）は、イベント当日の駐車場・トイレ・シャトルバスの混雑を共有するサービスです。地域のお店や企業との協賛・掲載パートナーを、これから検討しています。',
};

/** 問い合わせの種類（既存の「スポンサー・協賛のご相談」をそのまま使う＝フォームの選択肢と合わせる） */
const CONTACT = `/contact?${new URLSearchParams({ topic: 'スポンサー・協賛のご相談' })}`;

/**
 * 協賛・掲載パートナー募集（2026-12 改修）。
 * 方針：将来の構想は「まだ実施していない」と明示する。料金・掲載方法・クーポンの条件は未確定と書く。
 * 広告・協賛は「広告」「PR」「協賛」と区別して載せ、利用者の判断を妨げない場所だけに置く（情報の中立性）。
 */
export default function SponsorPage() {
  return (
    <div className="container" style={{ maxWidth: 720, paddingTop: 16 }}>
      <h1 className="page-title">協賛・掲載パートナー募集</h1>
      <p style={{ fontSize: 18, fontWeight: 900, margin: '8px 0 14px' }}>地域のイベントを、地域のお店と一緒に盛り上げる。</p>
      <p>{SITE_NAME}（イベナウ！）は、全国のイベント情報と、イベント当日の駐車場・トイレ・シャトルバスの混雑状況を共有するサービスです。
        利用してくださる方が増えていくことを目指し、地域のお店や企業と連携した取り組みを検討しています。</p>

      <section className="section">
        <h2>こんな取り組みを考えています（構想）</h2>
        <p className="muted small" style={{ marginTop: -4 }}>※ いずれも構想の段階で、まだ実施していません。</p>
        <ul>
          <li><strong>① 地域のお店・企業の掲載</strong>：イベント周辺の飲食店・宿泊施設・観光施設・地域のサービス事業者の情報を、イベントページに掲載する。</li>
          <li><strong>② 来場者向けのクーポン</strong>：地域の飲食店や店舗で使える割引・特典。条件と予算を、協賛する店舗・企業と事前に決めたうえで実施します。</li>
          <li><strong>③ イベント単位の協賛</strong>：特定のイベントのページに、協賛企業・協賛店舗として掲載する。</li>
          <li><strong>④ 地域情報の紹介</strong>：イベント周辺の飲食店・宿泊施設・観光スポットなどを紹介する。</li>
        </ul>
      </section>

      <section className="section">
        <h2>協賛・掲載パートナーを募集しています</h2>
        <p>サービスは立ち上げの段階のため、掲載の内容・料金・協賛の方法は、まだ決まっていません。
          地域のお店や企業、イベントに関わる方々と相談しながら、双方にとってメリットのある形を一緒に考えていきたいと思っています。</p>
        <p>例えば、次のようなご相談を歓迎します。</p>
        <ul>
          <li>地域のお店を紹介してほしい</li>
          <li>イベントに関連した広告を出したい</li>
          <li>クーポンの企画に参加したい</li>
        </ul>
        <p style={{ marginTop: 16 }}><Link className="btn pop" href={CONTACT}>お問い合わせ</Link></p>
      </section>

      <section className="section">
        <h2>イベナウについて</h2>
        <p>イベナウは、イベント当日の混雑情報を共有するインフラを目指している、独立した情報サービスです。
          イベナウ！は非公式のサービスで、各イベントの主催者・会場とは関係がありません。協賛いただいても、主催者の公認にはなりません。</p>
        <ul>
          <li>掲載する広告や協賛の情報は、利用者の情報収集や判断を妨げない場所に置き、「広告」「PR」「協賛」などと明確に区別して載せます。</li>
          <li>協賛する企業や店舗が、イベントの情報や利用者の投稿を変えることはありません。</li>
          <li>クーポンや割引は、協賛する店舗・企業と条件や予算を事前に決めたうえで実施します。</li>
          <li>数字（閲覧数・投稿数など）は、実際の数字だけをお伝えします。</li>
        </ul>
      </section>

      <p style={{ marginTop: 20 }}><Link className="btn pop" href={CONTACT}>お問い合わせ</Link></p>
    </div>
  );
}
