import type { Metadata } from 'next';
import Link from 'next/link';
import { areaCounts, areaPath, newestEvents, newYearSeason, soonEvents, NEWYEAR_PATH } from '@/lib/areas';
import { REGIONS } from '@/lib/prefectures';
import { ldScript } from '@/lib/structured';
import { siteUrl } from '@/lib/site';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: '都道府県から探す イベントの駐車場・トイレ・混雑状況',
  description: '全国の都道府県ごとに、開催中・これから開かれるイベントの駐車場・トイレ・シャトルバスの場所と、来場者が投稿する当日の混雑状況を確認できます。',
  alternates: { canonical: '/areas' },
};

/** 都道府県の一覧（掲載中のイベントがある県だけリンク） */
export default async function AreasPage() {
  const [counts, newest, soon] = await Promise.all([areaCounts(), newestEvents().catch(() => []), soonEvents().catch(() => [])]);
  const days = [...new Set(soon.map((e) => e.start_date))];
  const ld = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'イベナウ！', item: `${siteUrl()}/` },
    { '@type': 'ListItem', position: 2, name: '都道府県から探す', item: `${siteUrl()}/areas` },
  ] };
  return (
    <div className="container" style={{ maxWidth: 760 }}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldScript(ld) }} />
      <h1 className="page-title">都道府県から探す</h1>
      <p className="muted small">開催中・これから開かれるイベントの駐車場・トイレの情報がある都道府県です。</p>
      {newYearSeason() && <p><Link className="home-more" href={NEWYEAR_PATH}>🎍 年末年始（初詣・カウントダウン）の駐車場・交通規制 →</Link></p>}
      {REGIONS.map((r) => (
        <section key={r.name} className="section area-region">
          <h2 className="area-region-h">{r.name}</h2>
          <ul className="area-prefs">
            {r.prefs.map((p) => {
              const n = counts.get(p) ?? 0;
              return <li key={p}>{n ? <Link href={areaPath(p)}>{p}<span className="count-badge">{n}</span></Link> : <span className="muted">{p}</span>}</li>;
            })}
          </ul>
        </section>
      ))}
      {days.length > 0 && (
        <section className="section" id="soon">
          <h2 className="area-region-h">これから30日のイベント（日付順）</h2>
          {days.map((d) => (
            <div key={d} className="soon-d">
              <h3>{Number(d.slice(5, 7))}/{Number(d.slice(8, 10))}（{'日月火水木金土'[new Date(`${d}T00:00:00Z`).getUTCDay()]}）から</h3>
              <ul>{soon.filter((e) => e.start_date === d).map((e) => <li key={e.slug}><Link href={`/events/${e.slug}`}>{e.name}</Link><small>{e.prefecture}</small></li>)}</ul>
            </div>
          ))}
        </section>
      )}
      {newest.length > 0 && (
        <section className="section">
          <h2 className="area-region-h">新しく載せたイベント</h2>
          <ul className="ny-list">{newest.map((e) => <li key={e.slug}><Link href={`/events/${e.slug}`}><strong>{e.name}</strong></Link><span className="muted small">{e.prefecture}・{Number(e.start_date.slice(5, 7))}/{Number(e.start_date.slice(8, 10))}〜の駐車場・トイレ</span></li>)}</ul>
        </section>
      )}
    </div>
  );
}
