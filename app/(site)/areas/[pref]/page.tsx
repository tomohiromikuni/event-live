import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ItemList } from '@/components/EventCard';
import { areaEvents, areaPath, newYearSeason, NEWYEAR_PATH } from '@/lib/areas';
import { cardFacts } from '@/lib/queries';
import { PREFECTURES } from '@/lib/prefectures';
import { venueList, venuePath } from '@/lib/venues';
import { ldScript } from '@/lib/structured';
import { siteUrl } from '@/lib/site';
import { todayJST } from '@/lib/dates';

export const dynamic = 'force-dynamic';

type P = { params: Promise<{ pref: string }> };
const dec = (s: string) => { try { return decodeURIComponent(s); } catch { return s; } };
const SHOW = 30;

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const pref = dec((await params).pref);
  if (!PREFECTURES.includes(pref)) return { robots: { index: false } };
  const events = await areaEvents(pref, 5);
  const y = todayJST().slice(0, 4);
  return {
    title: `${pref}のイベント 駐車場の空き情報・トイレ・混雑状況（${y}）`,
    description: `${pref}で開催中・これから開かれるイベント${events.length ? `（${events.slice(0, 3).map((e) => e.name).join('・')}など）` : ''}の駐車場・臨時駐車場・トイレの場所と、来場者が投稿する当日の空き情報・混雑状況。`,
    alternates: { canonical: areaPath(pref) },
    // 載っているイベントが無いときは検索エンジンに出さない（中身の無いページにしない）
    ...(events.length ? {} : { robots: { index: false, follow: true } }),
  };
}

/** 都道府県のページ：その県の開催中・これからのイベント（公開中のものだけ）と、会場のページ */
export default async function AreaPage({ params }: P) {
  const pref = dec((await params).pref);
  if (!PREFECTURES.includes(pref)) notFound();
  const [events, venues] = await Promise.all([areaEvents(pref, SHOW + 1), venueList()]);
  const shown = events.slice(0, SHOW);
  const facts = await cardFacts(shown.map((e) => e.id)).catch(() => undefined);
  const vs = venues.filter((v) => v.pref === pref).slice(0, 30);
  const url = `${siteUrl()}${areaPath(pref)}`;
  const ld = [
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'イベナウ！', item: `${siteUrl()}/` },
      { '@type': 'ListItem', position: 2, name: `${pref}のイベント`, item: url },
    ] },
    ...(shown.length ? [{ '@context': 'https://schema.org', '@type': 'ItemList', '@id': `${url}#events`, name: `${pref}のイベントの駐車場・トイレ`,
      itemListElement: shown.map((e, i) => ({ '@type': 'ListItem', position: i + 1, url: `${siteUrl()}/events/${e.slug}`, name: e.name })) }] : []),
  ];
  return (
    <div className="container" style={{ maxWidth: 760 }}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldScript(ld) }} />
      <p className="muted small crumbs"><Link href="/">イベナウ！</Link> ＞ <Link href="/areas">都道府県</Link> ＞ {pref}</p>
      <h1 className="page-title" style={{ marginTop: 4 }}>{pref}のイベントの駐車場・トイレ</h1>
      <p className="muted small">{pref}で開催中・これから開かれるイベントです。各ページで、駐車場・トイレの場所と、当日は来場者が投稿する混み具合を確認できます。</p>
      {newYearSeason() && <p><Link className="home-more" href={`${NEWYEAR_PATH}#${encodeURIComponent(pref)}`}>🎍 {pref}の初詣・年末年始の駐車場・交通規制 →</Link></p>}
      <section className="section">
        <ItemList events={shown} facts={facts} now={Date.now()} empty={`${pref}で掲載中のイベントは、いまはありません。`} />
        {events.length > SHOW && <p className="more-later"><Link href={`/search?pref=${encodeURIComponent(pref)}`}>{pref}のほかのイベント →</Link></p>}
      </section>
      {vs.length > 0 && (
        <section className="section">
          <div className="section-head"><h2>{pref}の会場の駐車場・トイレ</h2></div>
          <ul className="area-venues">{vs.map((v) => <li key={v.venue}><Link href={venuePath(v.pref, v.venue)}>{v.venue}</Link></li>)}</ul>
        </section>
      )}
      <p><Link href="/areas">ほかの都道府県から探す →</Link></p>
    </div>
  );
}
