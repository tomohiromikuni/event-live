import Ico from '@/components/Ico';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { eventSpots, listCategories } from '@/lib/queries';
import { venueData, venuePath } from '@/lib/venues';
import { crowdSummary } from '@/lib/summary';
import { ItemList } from '@/components/EventCard';
import { distM } from '@/lib/fromMe';
import type { Spot } from '@/lib/types';
import { facilitiesJsonLd, ldScript } from '@/lib/structured';
import { siteUrl } from '@/lib/site';
import { areaPath } from '@/lib/areas';

export const dynamic = 'force-dynamic';

type P = { params: Promise<{ pref: string; venue: string }> };
const dec = (s: string) => { try { return decodeURIComponent(s); } catch { return s; } };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { pref, venue } = await params;
  const d = await venueData(dec(pref), dec(venue));
  if (!d) return { robots: { index: false } };
  return {
    title: `${d.venue}の駐車場・トイレ・イベント当日の空き情報・混雑（${d.city || d.pref}）`,
    description: `${d.venue}（${d.pref}${d.city}）の周りの駐車場・公衆トイレの場所と、${d.venue}で開かれるイベントの当日の駐車場の空き情報・混雑状況。`,
    alternates: { canonical: venuePath(d.pref, d.venue) },
  };
}

const fmt = (m: number) => (m < 1000 ? `約${Math.max(50, Math.round(m / 50) * 50)}m` : `約${(m / 1000).toFixed(1)}km`);
const label = (s: Spot) => s.name.replace(/（会場から[^）]*）$/, '').trim();

/** 会場ページ：会場の常設の駐車場・トイレ（近い順）と、ここで開かれるイベント（開催中・これから） */
export default async function VenuePage({ params }: P) {
  const { pref, venue } = await params;
  const d = await venueData(dec(pref), dec(venue));
  if (!d) notFound();
  const [spots, cats] = await Promise.all([eventSpots(d.baseEventId), listCategories()]);
  const perm = spots.filter((s) => s.source === 'osm' && !s.generic && (s.lat || s.lng));
  const slugOf = new Map(cats.map((c) => [c.id, c.slug]));
  const center: [number, number] = [d.lat, d.lng];
  const list = (k: string) => perm.filter((s) => slugOf.get(s.category_id) === k).sort((a, b) => distM(center, [a.lat, a.lng]) - distM(center, [b.lat, b.lng])).slice(0, 10);
  const summary = crowdSummary({ name: d.venue, venue_name: d.venue, lat: d.lat, lng: d.lng, parking_info: '', shuttle_info: '', toilet_info: '', traffic_info: '' }, perm, cats);
  const rows = (k: string) => list(k).map((s) => {
    const n = s.note.replace(/・?会場から.+$/, '').replace(/規模：(大|中|小)（約(\d+)台）/, '約$2台').replace(/規模：(大|中|小)（目安）/, '$1規模');
    return <li key={s.id}><strong>{label(s)}</strong><span>{d.venue}から{fmt(distM(center, [s.lat, s.lng]))}{n && `・${n}`}</span></li>;
  });
  // 構造化データ：会場（場所・住所・位置）とパンくず、近くの駐車場・トイレ（ページに見えている中身と同じ・2026-12）
  const url = `${siteUrl()}${venuePath(d.pref, d.venue)}`;
  const ld = [
    { '@context': 'https://schema.org', '@type': 'Place', '@id': `${url}#place`, name: d.venue, url,
      address: { '@type': 'PostalAddress', addressRegion: d.pref, ...(d.city ? { addressLocality: d.city } : {}), addressCountry: 'JP' },
      geo: { '@type': 'GeoCoordinates', latitude: d.lat, longitude: d.lng } },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'イベナウ！', item: `${siteUrl()}/` },
      { '@type': 'ListItem', position: 2, name: `${d.pref}のイベント`, item: `${siteUrl()}${areaPath(d.pref)}` },
      { '@type': 'ListItem', position: 3, name: `${d.venue}の駐車場・トイレ`, item: url },
    ] },
    facilitiesJsonLd(d.venue, url, [...list('parking'), ...list('toilet')], cats, center),
  ].filter(Boolean);
  return (
    <div className="container venue-page" style={{ maxWidth: 760 }}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldScript(ld) }} />
      <p className="muted small crumbs"><Link href="/">イベナウ！</Link> ＞ <Link href={areaPath(d.pref)}>{d.pref}のイベント</Link> ＞ {d.city || d.venue}</p>
      <h1 className="page-title" style={{ marginTop: 4 }}>{d.venue}の駐車場・トイレ</h1>
      {summary && (
        <section className="topic-card info-card crowd-summary">
          {summary.parking.map((x) => <p key={x}>{x}</p>)}
          {summary.toilet.map((x) => <p key={x}>{x}</p>)}
        </section>
      )}
      {d.events.length > 0 && (
        <section className="section">
          <div className="section-head"><h2>{d.venue}で開かれるイベント</h2></div>
          <p className="muted small" style={{ margin: '-4px 0 10px' }}>当日の駐車場・トイレの混み具合は、イベントのページで来場者の投稿を確認できます。</p>
          <ItemList events={d.events} empty="" />
        </section>
      )}
      <section className="section">
        <div className="section-head"><h2><Ico n="parking" /> 近くの駐車場</h2></div>
        {list('parking').length ? <ul className="venue-list">{rows('parking')}</ul> : <p className="muted small">地図のデータに駐車場がありません。</p>}
      </section>
      <section className="section">
        <div className="section-head"><h2><Ico n="toilet" /> 近くのトイレ</h2></div>
        {list('toilet').length ? <ul className="venue-list">{rows('toilet')}</ul> : <p className="muted small">地図のデータにトイレがありません。</p>}
      </section>
      <p className="muted small">施設の情報は <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap</a> の協力者によるものです。イベント当日は、臨時の駐車場・仮設トイレや交通規制があることがあります。各イベントのページと公式の案内をご確認ください。</p>
      {d.events[0] && <p><Link className="btn" href={`/events/${d.events[0].slug}#map`}>地図で見る（{d.events[0].name}）</Link></p>}
    </div>
  );
}
