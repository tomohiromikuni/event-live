import Ico from '@/components/Ico';
import type { Metadata } from 'next';
import Link from 'next/link';
import { SITE_NAME } from '@/lib/site';

export const metadata: Metadata = { alternates: { canonical: '/organizers' },
  title: '主催者・関係者の方へ',
  description: `${SITE_NAME}（イベナウ！）を主催者・会場・自治体の方が使う方法。まだ載っていないイベントのページを無料で作成（だいたいの開催場所だけで可）、QRコードの配布、掲載の訂正・停止、公認ページ（駐車場の現地スタッフ入力・駐車場だけの表示）について。導入費・利用料は無料（現在）。`,
};

/** 主催者・関係者向けの案内（運営者の依頼 2026-12：「このサイトについて」から分けた）。実際の作りと違うことは書かない */
export default function Organizers() {
  return (
    <div className="container prose" style={{ maxWidth: 820 }}>
      <h1 className="page-title">主催者・関係者の方へ</h1>
      <p>イベナウ！は非公式ですが、<strong>自由に使ってください。</strong>費用はかかりません（現在）。</p>

      <section className="section">
        <h2>QRコードを配れます</h2>
        <p>イベントのページの「主催者・関係者の方へ」でQRコードを作れます。チラシ・看板・公式サイトに載せてください。会場に貼る<strong>A4のポスター</strong>（QRコード入り・イベント名と日程も自動で入ります）もそのまま印刷できます。</p>
      </section>
      <section className="section">
        <h2>外国語のページも自動でできます</h2>
        <p>英語・中国語（簡体字・繁体字）・韓国語・ベトナム語のページを<strong>自動で</strong>用意します。翻訳の手間・費用はかかりません。海外からの来場者には、画面の上の言語ボタン（🌐）で切り替えてもらえます。</p>
        <p className="small muted">イベントの内容は、よく見られているページ・大きなイベント・公認ページから自動で翻訳します（翻訳がまだのあいだは、画面の案内だけ外国語で、イベントの内容は日本語で出ます）。</p>
      </section>

      {/* まだ載っていないイベントの掲載（運営者の依頼 2026-12）。実際は運営が「掲載してほしいイベント」の問い合わせを見て手で登録する */}
      <section className="section" id="add" style={{ scrollMarginTop: 70 }}>
        <h2>まだ載っていないイベントも、無料でページを作ります</h2>
        <p>小さな町や村のお祭り・地域の行事でも大丈夫です。ご依頼をいただければ、<strong>無料で</strong>イベントのページを作ります。</p>
        <p><strong>ガイドマップ（会場図）が無くても作れます。</strong>近くの駐車場・トイレを地図にまとめ、当日は来場者の投稿で混み具合が分かるページにします。</p>
        {/* 教えてほしい情報（運営者の依頼 2026-12）。問い合わせフォームの記入例（components/ContactForm.tsx）とそろえる */}
        <div className="add-info">
          <h3>必ず教えてください</h3>
          <ul>
            <li><strong>イベント名</strong></li>
            <li><strong>開催日・時間</strong></li>
            <li><strong>だいたいの開催場所</strong>（住所・場所の名前。地図でも選べます）</li>
          </ul>
          <h3>あると、来場者がとても助かります</h3>
          <ul>
            <li><Ico n="parking" /> <strong>駐車場</strong>：臨時駐車場の場所・台数・料金（無いときは「駐車場なし」）</li>
            <li><Ico n="toilet" /> <strong>トイレ</strong>：仮設トイレの場所</li>
            <li><Ico n="bus" /> <strong>シャトルバス</strong>：乗り場・運行時間・料金</li>
            <li><Ico n="roadblock" /> <strong>交通規制</strong>：場所と時間</li>
            <li>🔗 <strong>公式サイト・会場図</strong>のURL</li>
          </ul>
        </div>
        <p className="small muted">分かる分だけで大丈夫です。運営が確認して、手で登録します。</p>
        <p><Link className="btn" href={`/contact?topic=${encodeURIComponent('掲載してほしいイベント')}`}>掲載を依頼する</Link></p>
      </section>

      <section className="section" id="official" style={{ scrollMarginTop: 70 }}>
        <h2>公認ページにできます</h2>
        <p>主催者・運営の方の申請で、<strong>公認ページ</strong>にできます。</p>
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
          <figcaption>スタッフの方が<strong>ご自分の携帯から</strong>、<br />いまの状況を投稿できます（QRコードを読むだけ・ログイン不要）</figcaption>
        </figure>
        <p className="ofc-quick" style={{ background: '#eff4ff' }}><strong>📣 「予定どおり開催」「開始が遅れます」「中止」を、責任者の方がすぐに知らせられます</strong>（選ぶだけ・ひとことも添えられます・開催の前日から）。</p>
        <p className="ofc-quick" style={{ background: '#eff4ff' }}><strong>駐車場だけの表示にもできます</strong>（トイレ・シャトルバスを外せます）。</p>
        <p className="ofc-quick"><strong>導入費・利用料は無料</strong>（現在）。お申し込みから<strong>最短その日のうち</strong>に使えます。</p>
        <p><Link className="btn" href="/contact?official=1">公認の申請・相談をする</Link></p>
      </section>

      <section className="section" id="stop" style={{ scrollMarginTop: 70 }}>
        <h2>訂正・掲載の停止</h2>
        <p>速やかに対応します。イベントのページのいちばん下<strong>「このページに関するお問い合わせ」</strong>から、停止・訂正・開催場所の修正を送れます。ガイドマップはイベントのページの「お願い」の枠から送れます（画像は保存しません）。</p>
      </section>

      <p className="small">関連：<Link href="/about">イベナウ！について</Link>／<Link href="/terms">利用規約</Link></p>
    </div>
  );
}
