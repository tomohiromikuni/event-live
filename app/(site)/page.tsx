import Ico from '@/components/Ico';
import Link from 'next/link';
import type { Metadata } from 'next';
import { FavList } from '@/components/Favorites';
import { SITE_NAME, SITE_NAME_KANA, UNOFFICIAL } from '@/lib/site';
import SearchSuggest from '@/components/SearchSuggest';
import { ldScript, orgJsonLd, siteJsonLd } from '@/lib/structured';
import { topHatsumode } from '@/lib/indexRank';
import { todayJST } from '@/lib/dates';
import { themeFor } from '@/lib/themes';
import { newYearEvents, newYearSeason, NEWYEAR_PATH, soonEvents, soonForTop } from '@/lib/areas';
import { actName, hallName, liveExamples, liveVenues, soonLives, todayLives, topLives } from '@/lib/topLive';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  // ライブが主役（運営者の判断 2027-01-01）：検索される言葉（ライブ・グッズ・入場・列）を前に
  title: { absolute: `${SITE_NAME_KANA}（${SITE_NAME}）｜ライブのグッズ・入場の列と混雑が「今」わかる${UNOFFICIAL ? '【非公式】' : ''}` },
  description: 'ライブ・コンサートの入場の列、グッズの列と売り切れ、館内のトイレ、終演後の駅と出口の混雑を、参加者どうしで知らせ合うサイト。ドーム・アリーナの公演のほか、花火・祭り・初詣の駐車場・トイレの混雑も。登録不要・無料。',
  alternates: { canonical: '/' },
};

/** ライブの日にわかること（実際にページで見られるものだけ） */
const LIVE_INFO = [
  { icon: 'gate', title: '入場の列', items: 'すぐ入れるか、何人くらい並んでいるか', bg: '#ffd23f' },
  { icon: 'goods', title: 'グッズ', items: '列の長さと、売り切れた商品', bg: '#ffb3c9' },
  { icon: 'toilet', title: '館内のトイレ', items: '場所と列（女性用・男性用）', bg: '#a5e8f5' },
  { icon: 'home', title: '終演と帰り', items: '終わった時間・駅と出口の混雑', bg: '#c9f2d0' },
];
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
const wd = (d: string) => '日月火水木金土'[new Date(`${d}T00:00:00Z`).getUTCDay()];
/** はじめから見せる「もうすぐのライブ」の数（のこりは「もっと見る」の中＝リンクはHTMLに残り、Google が全部のページに着ける） */
const SOON_MAX = 9, TODAY_MAX = 6, VENUE_MAX = 8;

/** トップページ：ライブが主役（運営者の判断・見本で決定 2027-01-01・v28.7）。初詣・花火・スポーツなどは「ライブ以外のイベント」にまとめる */
export default async function Home() {
  const now = Date.now(), today = todayJST();
  const [lives, newYear, soonAll] = await Promise.all([
    topLives().catch(() => []),
    newYearSeason() ? newYearEvents() : Promise.resolve([]), // 年末年始は、初詣の名所をトップから直接つなぐ（検索エンジンにも早く見つけてもらう・2026-12）
    soonEvents().catch(() => []),
  ]);
  const cards = await todayLives(lives, now), days = soonLives(lives, today), venues = liveVenues(lives), examples = liveExamples(lives);
  const nySeason = newYearSeason();
  // 有名な初詣への直接のリンク（11/20〜1/3・運営者の了承 2026-12-25）
  const shrines = nySeason && (today.slice(5) >= '11-20' || today.slice(5) <= '01-03') ? topHatsumode(newYear) : [];
  // ライブ以外の大きいイベント（5〜21日後）へ、日替わりで直接つなぐ（Google に早く見つけてもらう・2026-12-31）
  const inLive = new Set(lives.map((e) => e.slug)), soon = soonForTop(soonAll.filter((e) => !inLive.has(e.slug)), 8);
  // はじめに見せる日（日の途中では切らない）
  let n = 0;
  const cut = days.findIndex((d) => (n += d.items.length) >= SOON_MAX), first = cut < 0 ? days : days.slice(0, cut + 1), rest = cut < 0 ? [] : days.slice(cut + 1);
  const dayRows = (l: typeof days) => <div className="dls">{l.map((d) => (
    <div key={d.day} className="dl">
      <div className="dl-d"><b>{md(d.day)}</b><small>{wd(d.day)}</small></div>
      <ul>{d.items.map((e) => <li key={e.id}><Link href={`/events/${e.slug}`}><b>{actName(e)}</b><span>{hallName(e)}</span></Link></li>)}</ul>
    </div>))}</div>;
  const chip = (v: string) => <li key={v}><Link href={`/search?q=${encodeURIComponent(v)}`}><Ico n="stage" /> {v}</Link></li>;

  return (
    <div className="container hero-wrap home">
      {/* 構造化データ：サイト名（イベナウ！）と運営会社（検索エンジン・AI検索向け・2026-12） */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldScript({ '@context': 'https://schema.org', '@graph': [siteJsonLd(), orgJsonLd()] }) }} />
      <section className="hero">
        <div className="hero-copy">
          {UNOFFICIAL && <span className="unofficial-note">非公式</span>}
          <h1>ライブ会場の<br className="sp-only" />「今」がわかる。</h1>
          <p>入場の列・グッズの列・売り切れ・帰りの混雑。<br />参加者どうしで、リアルタイムに知らせ合えます。</p>
        </div>
        <form action="/search" className="search-box" role="search">
          <SearchSuggest placeholder="アーティスト名・会場で探す" label="アーティスト名・会場・イベント名で探す" />
          <button className="btn pop home-search-btn" type="submit">🔍 探す</button>
        </form>
        {examples.length > 0 && <p className="home-examples">例：{examples.map((x) => <Link key={x} href={`/search?q=${encodeURIComponent(x)}`}>{x}</Link>)}</p>}
      </section>

      <FavList />

      {cards.length > 0 && (
        <section className="section">
          <div className="section-head"><h2><Ico n="show" /> 今日のライブ</h2><small className="tl-day">{md(today)}（{wd(today)}）</small></div>
          {cards.slice(0, TODAY_MAX).map(({ e, name, venue, time, home, rows }) => (
            <Link key={e.id} href={`/events/${e.slug}`} className={`tl${rows.some((r) => r.hot) ? ' hot' : ''}`}>
              <span className="tl-h">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/themes/sm/${themeFor(e)?.key ?? 'live'}.webp`} alt="" width={66} height={66} />
                <span className="tl-x"><b className="tl-n">{name}</b><span className="tl-m">{venue}</span><span className="tl-t">{home ? <><Ico n="home" /> いまは帰りの時間帯</> : time}</span></span>
                <i aria-hidden="true">›</i>
              </span>
              {rows.map((r) => <span key={r.title} className={`tl-r${r.old ? ' old' : ''}`}><span><Ico n={r.icon} /> {r.title}</span><b style={r.old ? undefined : r.icon === 'soldout' ? { color: '#a3123f', padding: 0 } : { background: r.color }}>{r.label}</b><small>{r.ago}</small></span>)}
              {!rows.length && <span className="tl-r none"><span>🙋 まだ投稿なし</span><b>最初の1人になりませんか？</b></span>}
            </Link>
          ))}
          {cards.length > TODAY_MAX && <ul className="home-ny">{cards.slice(TODAY_MAX).map(({ e, name, venue }) => <li key={e.id}><Link href={`/events/${e.slug}`}><Ico n="show" /> {name}（{venue}）</Link></li>)}</ul>}
        </section>
      )}

      {days.length > 0 && (
        <section className="section">
          <div className="section-head"><h2>{cards.length ? 'もうすぐのライブ' : <><Ico n="show" /> 次のライブ</>}</h2></div>
          {dayRows(first)}
          {rest.length > 0 && <details className="dl-more"><summary>もっと先のライブを見る（30日分・あと{rest.reduce((a, d) => a + d.items.length, 0)}件）</summary>{dayRows(rest)}</details>}
        </section>
      )}

      {venues.length > 0 && (
        <section className="section">
          <div className="section-head"><h2>会場から探す</h2></div>
          <ul className="home-ny">{venues.slice(0, VENUE_MAX).map(chip)}</ul>
          {venues.length > VENUE_MAX && <details className="dl-more"><summary>ほかの会場（{venues.length - VENUE_MAX}）</summary><ul className="home-ny">{venues.slice(VENUE_MAX).map(chip)}</ul></details>}
        </section>
      )}

      <section className="section">
        <div className="section-head"><h2>ライブの日にわかること</h2></div>
        <div className="home-info">
          {LIVE_INFO.map((x) => <div key={x.title} className="home-info-item"><span className="wk-i" style={{ background: x.bg }} aria-hidden="true"><Ico n={x.icon} /></span><strong>{x.title}</strong><span className="hi-items">{x.items}</span></div>)}
        </div>
      </section>

      <section className="section">
        <div className="section-head"><h2><Ico n="firework" /> ライブ以外のイベント</h2><Link href="/search">すべて見る</Link></div>
        <p className="home-lead small muted">祭り・花火・スポーツなどは、駐車場・トイレの場所と混み具合がわかります。</p>
        <ul className="home-ny">
          {nySeason && <li><Link href={NEWYEAR_PATH}>🎍 初詣の駐車場・トイレ</Link></li>}
          <li><Link href="/search?genre=sports">⚽ スポーツの試合</Link></li>
          <li><Link href="/areas#soon">📅 日付から探す</Link></li>
          <li><Link href="/areas">🗾 都道府県から探す</Link></li>
          {shrines.map(({ e, label }) => <li key={e.id}><Link href={`/events/${e.slug}`}>{/寺|大師|成田山/.test(label) ? '🔔' : <Ico n="pray" />} {label}の初詣</Link></li>)}
        </ul>
        {soon.length > 0 && <ul className="home-ny home-soon" style={{ marginTop: 8 }}>{soon.map((e) => <li key={e.slug}><Link href={`/events/${e.slug}`}><b>{md(e.start_date)}</b><span>{e.name}</span></Link></li>)}</ul>}
      </section>

      <section className="section">
        <div className="home-cta" style={{ margin: 0 }}>
          <h3>並んだら、次の人に教えてあげよう！</h3>
          <p style={{ margin: 0 }}>ライブのページを開いて、列の様子を選ぶだけ。<br />登録不要・匿名です。</p>
        </div>
      </section>

      {/* 主催者向けの入り口（運営者の判断 2026-12・ライブが主役になってからは下へ） */}
      <Link href="/organizers#add" className="home-org">
        <span className="ho-i" aria-hidden="true"><Ico n="tell" /></span>
        <span className="ho-t"><small>イベントを主催する方へ</small><b>無料でイベントを掲載できます</b></span>
        <span className="ho-a" aria-hidden="true">›</span>
      </Link>

      <section className="section home-about">
        <div className="section-head"><h2>イベナウ！について</h2></div>
        <p>ライブやイベントの当日の列・混み具合を、参加者の投稿で知らせ合う独立した情報サービスです。</p>
        <ul className="home-about-points">
          <li>参加者の投稿と公式の案内は、分けて表示しています。</li>
          {UNOFFICIAL && <li>主催者の公式サイトではありません。最新の情報は各イベントの公式サイトでご確認ください。</li>}
        </ul>
        <p><Link href="/about" className="home-more">くわしく見る →</Link></p>
      </section>
    </div>
  );
}
