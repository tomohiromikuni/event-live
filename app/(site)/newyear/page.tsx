import type { Metadata } from 'next';
import Link from 'next/link';
import { areaPath, newYearEvents, newYearSeason, newYearYear, NEWYEAR_PATH } from '@/lib/areas';
import { cardFacts } from '@/lib/queries';
import { REGIONS } from '@/lib/prefectures';
import { fmtRange } from '@/lib/dates';
import { ldScript } from '@/lib/structured';
import { siteUrl } from '@/lib/site';
import type { EventCard } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const y = newYearYear();
  const events = newYearSeason() ? await newYearEvents() : [];
  return {
    title: `初詣・カウントダウン${y} 駐車場・トイレ・交通規制（全国・都道府県別）`,
    description: `${y}年の初詣・年越しカウントダウン・初日の出など、全国の年末年始のイベント${events.length ? `${events.length}件` : ''}の臨時駐車場・トイレ・交通規制と、来場者が投稿する当日の駐車場の空き情報・混雑状況を都道府県別にまとめています。`,
    alternates: { canonical: NEWYEAR_PATH },
    // 時期の外・載っているイベントが無いときは検索エンジンに出さない
    ...(events.length ? {} : { robots: { index: false, follow: true } }),
  };
}

/** 年末年始の特集：都道府県ごとに、年末年始の公開イベントを短い行で（臨時駐車場・仮設トイレの数は実数だけ） */
export default async function NewYearPage() {
  const y = newYearYear();
  const events = newYearSeason() ? await newYearEvents() : [];
  const facts = await cardFacts(events.map((e) => e.id)).catch(() => undefined);
  const byPref = new Map<string, EventCard[]>();
  for (const e of events) byPref.set(e.prefecture, [...(byPref.get(e.prefecture) ?? []), e]);
  const prefs = REGIONS.flatMap((r) => r.prefs).filter((p) => byPref.has(p));
  const url = `${siteUrl()}${NEWYEAR_PATH}`;
  const ld = [
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'イベナウ！', item: `${siteUrl()}/` },
      { '@type': 'ListItem', position: 2, name: `初詣・カウントダウン${y}の駐車場・交通規制`, item: url },
    ] },
    ...(events.length ? [{ '@context': 'https://schema.org', '@type': 'ItemList', '@id': `${url}#events`, name: `初詣・カウントダウン${y}の駐車場・トイレ`,
      itemListElement: events.slice(0, 100).map((e, i) => ({ '@type': 'ListItem', position: i + 1, url: `${siteUrl()}/events/${e.slug}`, name: e.name })) }] : []),
  ];
  return (
    <div className="container" style={{ maxWidth: 760 }}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldScript(ld) }} />
      <p className="muted small crumbs"><Link href="/">イベナウ！</Link> ＞ 年末年始</p>
      <h1 className="page-title" style={{ marginTop: 4 }}>初詣・カウントダウン{y}の駐車場・トイレ・交通規制</h1>
      <p className="muted small">年末年始（12/20〜1/10）に開かれる全国の初詣・年越し・初日の出などのイベントです。各ページで、公式の臨時駐車場・交通規制の案内と、当日は来場者が投稿する駐車場・トイレの混み具合を確認できます。</p>
      {prefs.length > 0 ? (
        <>
          <nav className="ny-jump" aria-label="都道府県">{prefs.map((p) => <a key={p} href={`#${encodeURIComponent(p)}`}>{p.replace(/[都府県]$/, '')}</a>)}</nav>
          {prefs.map((p) => (
            <section key={p} id={p} className="section ny-pref">
              <div className="section-head"><h2>{p}の初詣・年末年始</h2><Link href={areaPath(p)}>{p}のイベント</Link></div>
              <ul className="ny-list">
                {byPref.get(p)!.map((e) => {
                  const f = facts?.get(e.id);
                  return (
                    <li key={e.id}>
                      <Link href={`/events/${e.slug}`}><strong>{e.name}</strong></Link>
                      <span className="muted small">{fmtRange(e.start_date, e.end_date)}・{e.city}</span>
                      {f && (f.tempParking > 0 || f.tempToilet > 0) && (
                        <span className="fact-chips">
                          {f.tempParking > 0 && <span className="fact-chip temp">臨時駐車場 {f.tempParking}か所</span>}
                          {f.tempToilet > 0 && <span className="fact-chip temp">仮設トイレ {f.tempToilet}か所</span>}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </>
      ) : (
        <p className="empty">{newYearSeason() ? '年末年始のイベントは、いま情報を集めています。' : `年末年始の特集は、毎年11月下旬から公開します。`}</p>
      )}
      <p><Link href="/areas">都道府県から探す →</Link></p>
    </div>
  );
}
