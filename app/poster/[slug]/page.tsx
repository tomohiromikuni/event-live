import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import QRCode from 'qrcode';
import { getEventBySlug } from '@/lib/queries';
import { fmtRange, isEnded } from '@/lib/dates';
import { hiddenCats } from '@/lib/hideCats';
import { one } from '@/lib/db';
import { siteUrl } from '@/lib/site';
import PrintButton from './PrintButton';
import './poster.css';

export const dynamic = 'force-dynamic';
// 会場に貼る A4 ポスター（案B・運営者の判断 2026-12）。検索エンジンには出さない。
// QRコードはサーバーの中で SVG に描くだけ（外部のサービスを使わない・保存しない・個人情報なし）
export const metadata: Metadata = { title: '会場に貼るポスター（A4）', robots: { index: false, follow: false } };

const BUBBLE = 'M22 8h66a16 16 0 0 1 16 16v38a16 16 0 0 1-16 16H48L26 96V78h-4A16 16 0 0 1 6 62V24A16 16 0 0 1 22 8z';

export default async function PosterPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const e = await getEventBySlug(slug);
  if (!e || !e.published) notFound();
  const pageUrl = `${siteUrl()}/events/${e.slug}`;
  if (isEnded(e.end_date)) {
    return <div className="pst-msg">このイベントは終了しました。<a href={pageUrl}>イベントのページへ</a></div>;
  }
  const hide = hiddenCats(e.hide_cats);
  // 「バスは？」はシャトルバスの案内・乗り場があるときだけ（無いものは書かない）
  const shuttle = !hide.has('shuttle') && (!!e.shuttle_info?.trim() || !!(await one<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM spots s JOIN spot_categories c ON c.id = s.category_id WHERE s.event_id = $1 AND c.slug = 'shuttle'`, [e.id]))?.n);
  const subs = [!hide.has('toilet') && 'トイレの列は', shuttle && 'バスは'].filter(Boolean) as string[];
  // ?ref=poster：アクセスの「どこから来たか」で、ポスターのQRから来た分が分かるように
  const qr = await QRCode.toString(`${pageUrl}?ref=poster`, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#1b1530', light: '#ffffff' } });
  const title = e.name;
  const where = [e.city, e.venue_name && e.venue_name.length <= 20 ? e.venue_name : ''].filter(Boolean).join(' ');
  const long = title.length > 18;
  return (
    <div className="pst-wrap">
      <div className="pst-bar">
        <PrintButton />
        <span>A4・縦で印刷してください（「背景のグラフィック」をオンにすると色がきれいに出ます）</span>
        <a href={pageUrl}>‹ イベントのページへ戻る</a>
      </div>
      <div className="pst-a4">
        <div className="pst-card">
          <div className={`pst-name${long ? ' long' : ''}`}>{title}</div>
          <div className="pst-when">📅 {fmtRange(e.start_date, e.end_date)}{where ? `　📍 ${where}` : ''}</div>
          <h1 className="pst-q1">駐車場<span className="pk">、</span><br />空いてる<span className="pk">？</span></h1>
          {subs.length > 0 && <p className="pst-q2">{subs.map((s, i) => <span key={i}>{s}<span className="pk">？</span></span>)}</p>}
          <div className="pst-mid">
            <div className="pst-qr" dangerouslySetInnerHTML={{ __html: qr }} />
            <div className="pst-side">
              <p className="big">ここで<br />みんなの<br /><span className="now">「今」</span>が<br />見られます</p>
              <p className="sm">スマホのカメラで<br />読みとるだけ</p>
            </div>
          </div>
          <div className="pst-steps">
            <div><i>👀</i><b>① 見る</b><span>混み具合と場所</span></div>
            <div><i>👆</i><b>② タップ</b><span>見た状況を1回</span></div>
            <div><i>🤝</i><b>③ 助け合い</b><span>登録不要・無料</span></div>
          </div>
          <div className="pst-foot">
            <div className="pst-logo">
              <svg width="50" height="47" viewBox="0 0 110 104" aria-hidden="true">
                <path d={BUBBLE} fill="#1b1530" transform="translate(5 5)" />
                <path d={BUBBLE} fill="#ffd23f" stroke="#1b1530" strokeWidth="6" strokeLinejoin="round" />
                <circle cx="38" cy="43" r="9" fill="#e0245e" stroke="#1b1530" strokeWidth="5" />
                <path d="M56 30q10 13 0 26M68 22q17 21 0 42" fill="none" stroke="#1b1530" strokeWidth="6" strokeLinecap="round" />
              </svg>
              <div><b>イベナウ！</b><span>www.evenow.jp</span></div>
            </div>
            {e.official
              ? <p className="pst-note">主催者の申請による公認ページです。<br />当日の変更は主催者の案内もご確認ください。</p>
              : <p className="pst-note">来場者の投稿でつくる非公式の情報サービスです。<br />最新の案内は主催者の発表もご確認ください。</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
