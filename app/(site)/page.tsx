import Link from 'next/link';
import type { Metadata } from 'next';
import { EventItem } from '@/components/EventCard';
import { relTime } from '@/lib/freshness';
import { FavList } from '@/components/Favorites';
import { cardFacts, liveEvents, searchEvents, type CardFacts } from '@/lib/queries';
import { SITE_NAME, SITE_NAME_KANA, UNOFFICIAL } from '@/lib/site';
import SearchSuggest from '@/components/SearchSuggest';
import KindIcon from '@/components/Icon';
import { ldScript, orgJsonLd, siteJsonLd } from '@/lib/structured';
import type { EventCard as EventCardT } from '@/lib/types';
import { topHatsumode } from '@/lib/indexRank';
import { todayJST } from '@/lib/dates';
import { newYearEvents, newYearSeason, NEWYEAR_PATH, soonEvents, soonForTop } from '@/lib/areas';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  // 検索される言葉（イベント＋駐車場・トイレ・混雑）を前に、サービス名はその後（2026-12 見直し）
  title: { absolute: `${SITE_NAME_KANA}（${SITE_NAME}）｜イベント会場の駐車場・トイレの混雑が「今」わかる${UNOFFICIAL ? '【非公式】' : ''}` },
  description: '花火大会・お祭り・初詣・イルミネーションなど、全国のイベント会場の駐車場・トイレ・シャトルバスの場所と、来場者が投稿する当日の駐車場の空き情報・混雑状況。公式の臨時駐車場・交通規制の案内もまとめて確認できます。登録不要・無料。',
  alternates: { canonical: '/' },
};

/** 注目のイベントは少しだけ（ポータルにしない）。現地の投稿がある → 開催中 → 近日開催の順に、実際のデータから */
const FEATURED_MAX = 6;

/**
 * イベナウで確認できる情報。情報の出どころ（来場者の投稿／公式の案内）を分けて書く（未実装のものを実装済みに見せない）。
 * 周辺道路は来場者の投稿を受け付けていないため「公式の案内」だけ。
 */
const INFO: { slug: string; title: string; items: string; src: string }[] = [
  { slug: 'parking', title: '駐車場', items: '空き状況・満車・入庫待ち', src: '来場者の投稿＋公式の案内' },
  { slug: 'toilet', title: 'トイレ', items: '待ち時間・混雑状況', src: '来場者の投稿＋公式の案内' },
  { slug: 'shuttle', title: 'シャトルバス', items: '乗り場・待ち時間・混雑', src: '来場者の投稿＋公式の案内' },
  { slug: 'traffic', title: '周辺道路', items: '交通規制・通行止め', src: '公式の案内' },
];
/**
 * 検索の例：実際に載っているイベントの名前から短く作る（押すとふつうの検索になり、必ず見つかる）。
 * 年・回数・かっこ書きを外し、短いものを最大3つ。載っているイベントが無ければ出さない
 */
function shortName(name: string) {
  return name.normalize('NFKC').replace(/[【\[（(「『].*?[】\]）)」』]/g, '').replace(/第?\s*\d+\s*回/g, '')
    .replace(/(19|20)\d{2}(\s*[-〜~–]\s*(19|20)?\d{2,4})?\s*(年度?)?/g, '').replace(/令和\s*\d+\s*年度?/g, '').replace(/\s+/g, ' ').trim();
}
/** イベントらしい言葉（花火・祭り・イルミネーションなど）を含む名前を優先する。人の名前・作品名だけの例を避けるため */
const EVENT_WORD_RE = /(花火|祭|まつり|マツリ|フェス|イルミ|ライトアップ|ナイト|灯|あかり|カウントダウン|マラソン|マルシェ|市$|桜|紅葉|雪|ランタン|ルミナ|ミナージュ|イリュージョン|パレード|ビアガーデン|夏祭|盆踊|納涼)/i;
function pickExamples(events: EventCardT[]): string[] {
  const out: string[] = [];
  // イベントらしい言葉を含むものが先（同じ条件なら元の並び＝現地の投稿あり→開催中→近日）
  const sorted = [...events].sort((a, b) => Number(!EVENT_WORD_RE.test(a.name)) - Number(!EVENT_WORD_RE.test(b.name)));
  for (const e of sorted) {
    // 短ければそのまま、長ければ最初の区切りまで（日本語の名前のときだけ。英字の1語だけ＝「KOBE」などは使わない）
    const full = shortName(e.name), first = full.split(' ')[0];
    const n = full.length <= 14 ? full : /[ぁ-んァ-ヶ一-龠]/.test(first) && first.length <= 14 ? first : '';
    if (n.length < 3 || out.includes(n) || !e.name.normalize('NFKC').includes(n) || !EVENT_WORD_RE.test(n)) continue; // 短くした名前にもイベントらしい言葉が残るものだけ
    out.push(n);
    if (out.length >= 3) break;
  }
  return out;
}

export default async function Home() {
  const [live, today, upcoming, newYear, soonAll] = await Promise.all([
    liveEvents(),
    searchEvents({ when: 'today', limit: FEATURED_MAX }),
    searchEvents({ when: 'upcoming', limit: FEATURED_MAX }),
    newYearSeason() ? newYearEvents() : Promise.resolve([]), // 年末年始は、初詣の名所をトップから直接つなぐ（検索エンジンにも早く見つけてもらう・2026-12）
    soonEvents().catch(() => []), // 5〜21日後のイベントへ、日替わりで直接つなぐ（Google に早く見つけてもらう・2026-12-31）
  ]);
  // 並び：①現地からの投稿がある（直近1時間）→ ②開催中 → ③開催が近い。中止のイベントは紹介しない
  const seen = new Set<number>();
  const featured: EventCardT[] = [];
  // 年末年始は、注目のイベントの半分（3件）を初詣・年越しに。日ごとに順番を変えて、いろいろな名所を出す
  const nyBig = newYear.filter((e) => /初詣/.test(e.name) && (e as { special?: number }).special).slice(0, 15);
  const day = Math.floor((Date.now() + 9 * 3600_000) / 86400_000);
  const nyPick = nyBig.length ? [0, 1, 2].map((i) => nyBig[(day * 3 + i) % nyBig.length]) : [];
  for (const e of [...live, ...nyPick, ...today, ...upcoming]) {
    if (featured.length >= FEATURED_MAX || seen.has(e.id) || e.status === 'canceled') continue;
    seen.add(e.id); featured.push(e);
  }
  // 各イベントの最新の投稿の時刻（非表示にした投稿は除く。推測はしない）と、載っている駐車場・トイレの数（カードの札）
  const facts = await cardFacts(featured.map((e) => e.id)).catch(() => new Map<number, CardFacts>());
  const now = Date.now();
  const examples = pickExamples([...featured, ...upcoming]);
  const nySeason = newYearSeason();
  // 有名な初詣への直接のリンク（11/20〜1/3・運営者の了承 2026-12-25）
  const md = todayJST().slice(5);
  const shrines = nySeason && (md >= '11-20' || md <= '01-03') ? topHatsumode(newYear) : [];

  const soon = soonForTop(soonAll);

  return (
    <div className="container hero-wrap home">
      {/* 構造化データ：サイト名（イベナウ！）と運営会社（検索エンジン・AI検索向け・2026-12） */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldScript({ '@context': 'https://schema.org', '@graph': [siteJsonLd(), orgJsonLd()] }) }} />
      {/* ② メインビジュアル：何のサービスかと、イベント検索 */}
      <section className="hero">
        <div className="hero-copy">
          {UNOFFICIAL && <span className="unofficial-note">非公式</span>}
          <h1>イベント会場の<br className="sp-only" />「今」がわかる。</h1>
          <p>駐車場・トイレ・シャトルバス・周辺道路。<br />イベント当日のリアルな混雑情報を共有。</p>
        </div>
        <form action="/search" className="search-box" role="search">
          <SearchSuggest placeholder="イベント名・地域で探す" label="イベント名・地域・都道府県で探す" />
          <button className="btn pop home-search-btn" type="submit">🔍 探す</button>
        </form>
        {examples.length > 0 && <p className="home-examples">例：{examples.map((x) => <Link key={x} href={`/search?q=${encodeURIComponent(x)}`}>{x}</Link>)}</p>}
        {/* 都道府県・年末年始の特集への入り口（1行だけ・一覧はトップに置かない・2026-12） */}
        <p className="home-areas">
          {nySeason && <Link href={NEWYEAR_PATH} className="ny">🎍 初詣・カウントダウンの駐車場・交通規制</Link>}
          <Link href="/areas">都道府県から探す →</Link>
        </p>
      </section>

      {/* 主催者向けの入り口（案A・運営者の判断 2026-12）：検索のすぐ下に細い帯を1つだけ */}
      <Link href="/organizers#add" className="home-org">
        <span className="ho-i" aria-hidden="true">📣</span>
        <span className="ho-t"><small>イベントを主催する方へ</small><b>無料でイベントを掲載できます</b></span>
        <span className="ho-a" aria-hidden="true">›</span>
      </Link>

      <FavList />

      {shrines.length > 0 && (
        <section className="section">
          <div className="section-head"><h2>初詣の駐車場・トイレ</h2><Link href={NEWYEAR_PATH}>すべて見る</Link></div>
          <ul className="home-ny">
            {shrines.map(({ e, label }) => <li key={e.id}><Link href={`/events/${e.slug}`}>{/寺|大師|成田山/.test(label) ? '🔔' : '⛩️'} {label}の初詣</Link></li>)}
          </ul>
        </section>
      )}

      {/* ③ イベナウで確認できる情報 */}
      <section className="section">
        <div className="section-head"><h2>イベナウ！で確認できる情報</h2></div>
        <div className="home-info">
          {INFO.map((x) => (
            <div key={x.slug} className={`home-info-item ${x.slug}`}>
              <span className="hi-icon"><KindIcon kind="category" slug={x.slug} emoji="" size={22} strokeWidth={2.4} /></span>
              <strong>{x.title}</strong>
              <span className="hi-items">{x.items}</span>
              <span className={`hi-src ${x.src === '公式の案内' ? 'official' : ''}`}>{x.src}</span>
            </div>
          ))}
        </div>
      </section>

      {/* ④ 注目のイベント（実際のデータだけ。無ければ出さない） */}
      {featured.length > 0 && (
        <section className="section">
          <div className="section-head"><h2>注目のイベント</h2><Link href="/search">すべて見る</Link></div>
          <div className="event-list">
            {featured.map((e) => { const f = facts.get(e.id); const last = f?.last ?? null; return <EventItem key={e.id} e={e} post={{ last, ago: last ? relTime(last, now) : '' }} facts={f ? { ...f, last: null } : undefined} now={now} />; })}
          </div>
        </section>
      )}

      {soon.length > 0 && (
        <section className="section">
          <div className="section-head"><h2>もうすぐのイベント</h2><Link href="/areas#soon">日付順に見る</Link></div>
          <ul className="home-ny home-soon">
            {soon.map((e) => <li key={e.slug}><Link href={`/events/${e.slug}`}><b>{Number(e.start_date.slice(5, 7))}/{Number(e.start_date.slice(8, 10))}</b><span>{e.name}</span></Link></li>)}
          </ul>
        </section>
      )}

      {/* ⑤ イベナウの使い方・投稿の案内（投稿はイベントのページから。トップには投稿フォームを置かない） */}
      <section className="section">
        <div className="section-head"><h2>イベナウ！の使い方</h2></div>
        <div className="home-cta">
          <h3>あなたの投稿が、誰かの助けになります。</h3>
          <p>現地で見た駐車場・トイレの混み具合を、ワンタップで教えてください。</p>
        </div>
        <ol className="home-steps">
          <li><span className="hs-n">1</span><div><strong>イベントを探す</strong><span>イベント名や地域で検索</span></div></li>
          <li><span className="hs-n">2</span><div><strong>現地の混雑を確認する</strong><span>駐車場・トイレの場所と混み具合</span></div></li>
          <li><span className="hs-n">3</span><div><strong>見た状況を投稿する</strong><span>ワンタップ・登録不要・匿名</span></div></li>
        </ol>
      </section>

      {/* ⑥ イベナウについて */}
      <section className="section home-about">
        <div className="section-head"><h2>イベナウ！について</h2></div>
        <p>イベント当日の駐車場・トイレの混み具合を、来場者の投稿で共有する独立した情報サービスです。</p>
        <ul className="home-about-points">
          <li>来場者の投稿と公式の案内は、分けて表示しています。</li>
          {UNOFFICIAL && <li>主催者の公式サイトではありません。最新の情報は各イベントの公式サイトでご確認ください。</li>}
        </ul>
        <p><Link href="/about" className="home-more">くわしく見る →</Link></p>
      </section>
    </div>
  );
}
