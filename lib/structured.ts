import { hmOf, lengthOf, type PastEnd, type Show } from './showEnd';
import { isPickup, isSoccer } from './goods';
import { distM } from './fromMe';
import { cleanNote } from './noteClean';
import { cleanInfoText } from './infoText';
import { siteUrl } from './site';
import type { Category, Spot } from './types';

/**
 * 検索エンジン・AI検索向けの構造化データと「よくある質問」（2026-12・SEOの見直し）。
 * どれも載っているデータだけから作る（推測で書かない・分からないものは「確認できていません」）。
 * 構造化データの中身は、ページに見えている内容と同じにする（Google の決まり）。
 */

/** 運営（Wide Link株式会社）とサイト。トップページと各ページの publisher に使う */
export function orgJsonLd() {
  return {
    '@type': 'Organization', '@id': `${siteUrl()}/#org`, name: 'Wide Link株式会社', alternateName: 'ワイドリンク', url: 'https://wide-link.net/',
    address: { '@type': 'PostalAddress', addressRegion: '秋田県', addressLocality: '北秋田市', addressCountry: 'JP' },
  };
}
export function siteJsonLd() {
  return {
    '@type': 'WebSite', '@id': `${siteUrl()}/#site`, name: 'イベナウ！', alternateName: ['EVENOW', 'イベナウ'], url: `${siteUrl()}/`, inLanguage: 'ja',
    description: 'ライブ会場の入場・グッズの列や売り切れ、終演後の混雑と、全国のイベント会場の駐車場・トイレの混雑状況を、来場者の投稿で知らせ合う非公式の情報サービス。',
    publisher: { '@id': `${siteUrl()}/#org` },
  };
}
export const ldScript = (data: unknown) => JSON.stringify(data).replace(/</g, '\\u003c');

const label = (s: Spot) => s.name.replace(/（会場から[^）]*）$/, '').trim();
const clip = (s: string, n: number) => {
  const t = cleanInfoText(s).replace(/\s+/g, ' ').trim();
  if (t.length <= n) return t;
  const cut = t.slice(0, n);
  const end = Math.max(cut.lastIndexOf('。'), cut.lastIndexOf('、'));
  return `${end > n * 0.5 ? cut.slice(0, end + 1) : cut}…`;
};

/** 公式の臨時・仮設の補足から、台数・料金などの短い中身だけ（種類の前置き・位置の話は外す） */
const shortNote = (note: string) => cleanNote(note).replace(/^[^（・]*（[^）]*）・?/, '').replace(/・?(地図の)?位置は[^・。]*/g, '').replace(/^[・。]|[・。]$/g, '').trim();
/** 「A（約300台・無料）・B など7か所」。補足は25字まで・最大5か所 */
const listTemps = (xs: Spot[]) => xs.slice(0, 5).map((s) => {
  const t = shortNote(s.note);
  return t && t.length <= 25 ? `${label(s)}（${t}）` : label(s);
}).join('・') + (xs.length > 5 ? ` など${xs.length}か所` : '');

type FaqEv = { name: string; parking_info: string; shuttle_info: string; traffic_info: string; toilet_info: string; crowd_info?: string; venue_name?: string; address?: string; prefecture?: string; city?: string; start_date?: string; end_date?: string };
export type Faq = { q: string; a: string };

/** よくある質問（イベント名＋駐車場・トイレ・シャトルバス・交通規制・混雑で調べた人への短い答え） */
export function eventFaq(ev: FaqEv, spots: Spot[], cats: Category[], summary: { parking: string[]; toilet: string[] } | null, hide: Set<string>, areaLabel = ''): Faq[] {
  const slug = new Map(cats.map((c) => [c.id, c.slug]));
  const temps = (k: string) => spots.filter((s) => slug.get(s.category_id) === k && s.source === 'official_temp' && !/常設/.test(s.note));
  const out: Faq[] = [];
  const n = ev.name;
  // 会場名（「会場名＋駐車場」「イベント名＋会場・場所」で調べた人向け・2026-12）。場所を並べた名前・長い名前は使わない
  const v = ev.venue_name && ev.venue_name.length <= 25 && !/[、,，/／]|ほか|各所|市内|町内|一帯|など/.test(ev.venue_name) ? ev.venue_name : '';
  const where = `${ev.prefecture ?? ''}${ev.city ?? ''}`;
  if (v || ev.address?.trim()) out.push({
    q: `${n}の会場・場所はどこですか？`,
    a: `${v ? `会場は${v}` : '開催場所は'}（${ev.address?.trim() ? clip(ev.address, 60) : where}）です。${ev.start_date ? `開催日は${ev.start_date.replaceAll('-', '/')}${ev.end_date && ev.end_date !== ev.start_date ? `〜${ev.end_date.replaceAll('-', '/')}` : ''}です。` : ''}会場の近くの駐車場・トイレはこのページの地図で確認できます。`,
  });
  const pkTemp = temps('parking');
  const pkInfo = ev.parking_info.trim() ? clip(ev.parking_info, pkTemp.length ? 100 : 160) : '';
  out.push({
    q: `${n}に臨時駐車場はありますか？`,
    a: pkTemp.length
      ? `公式の案内では、臨時駐車場として${listTemps(pkTemp)}が案内されています。${pkInfo && !/^臨時駐車場(あり|有り)。?$/.test(pkInfo) ? `公式の駐車場の案内：${pkInfo}${/[。…！]$/.test(pkInfo) ? '' : '。'}` : ''}場所はこのページの地図と一覧で確認できます。`
      : pkInfo ? `公式の駐車場の案内：${pkInfo}` : '公式の臨時駐車場の案内は、まだ確認できていません。最新の情報は公式サイトをご確認ください。',
  });
  const permPk = (summary?.parking ?? []).find((x) => /常設の駐車場/.test(x));
  // 地名＋駐車場で調べた人向け（運営者の依頼 2026-12：「大曲 駐車場」「大曲 臨時駐車場」）。載っているデータがあるときだけ
  if (areaLabel && (pkTemp.length || permPk)) out.push({
    q: `${areaLabel}周辺の臨時駐車場・駐車場はどこですか？（${n}）`,
    a: `${pkTemp.length ? `${n}の日は、公式の案内で臨時駐車場として${listTemps(pkTemp)}が案内されています。` : ''}${permPk ?? ''}当日の駐車場の空き情報・混雑状況は、このページで確認できます。`,
  });
  if (permPk) out.push({ q: v ? `${v}の近くに駐車場はありますか？（${n}）` : `${n}の会場の近くに駐車場はありますか？`, a: `${permPk}料金・台数は地図の一覧で確認できます。` });
  const tlTemp = hide.has('toilet') ? [] : temps('toilet');
  if (tlTemp.length) out.push({ q: `${n}に仮設トイレはありますか？`, a: `公式の案内では、仮設トイレとして${listTemps(tlTemp)}が案内されています。場所はこのページの地図と一覧で確認できます。` });
  if (!hide.has('toilet') && summary?.toilet.length) out.push({ q: `${n}のトイレはどこにありますか？${v ? `（${v}周辺）` : ''}`, a: summary.toilet.join('') });
  const stops = hide.has('shuttle') ? [] : temps('shuttle');
  if (!hide.has('shuttle') && ev.shuttle_info.trim()) out.push({ q: `${n}のシャトルバスは出ますか？`, a: `公式の案内：${clip(ev.shuttle_info, 200)}` });
  else if (stops.length) out.push({ q: `${n}のシャトルバスは出ますか？`, a: `公式の案内では、シャトルバスの乗り場として${listTemps(stops)}が案内されています。運行の時間は公式サイトでご確認ください。` });
  if (ev.traffic_info.trim()) out.push({ q: `${n}の交通規制はありますか？`, a: `公式の案内：${clip(ev.traffic_info, 160)}` });
  if (ev.crowd_info?.trim()) out.push({ q: `${n}の混雑予想・混みやすい時間は？`, a: `主催者の案内：${clip(ev.crowd_info, 120)}` });
  // 「駐車場 空き情報」「満車」で調べた人向け（運営者の依頼 2026-12）。来場者の投稿なので、無いときがあることも書く
  out.push({
    q: `${n}の駐車場の空き情報・満車の状況はわかりますか？`,
    a: `開催中は、来場者が投稿した駐車場の「空きあり・残りわずか・満車」を、何分前の投稿かと一緒にこのページで確認できます。投稿がまだ無いときは、駐車場の場所だけを表示します。`,
  });
  out.push({
    q: `${n}の駐車場・トイレの混雑状況はわかりますか？`,
    a: `開催中は、来場者が投稿した駐車場・トイレの「空いている・混んでいる」を、このページでリアルタイムに確認できます（登録不要・無料）。現地にいる方はワンタップで投稿できます。`,
  });
  return out;
}

/** ライブ・スポーツの「会場の中だけ」のページのよくある質問（載っているデータだけ・lib/hall.ts） */
export function hallFaq(ev: FaqEv & { goods_shops?: string; goods_note?: string }, o: { ends?: Show[]; past?: PastEnd | null; sports?: boolean; goods: boolean; lockers?: { floor: { venue: string; title?: string }; places: { name: string }[]; info: string }; toilets: number }): Faq[] {
  const n = ev.name, v = ev.venue_name || '会場', out: Faq[] = [];
  out.push({ q: `${n}の会場・場所はどこですか？`, a: `会場は${v}（${ev.address?.trim() ? clip(ev.address, 60) : `${ev.prefecture ?? ''}${ev.city ?? ''}`}）です。` });
  // 終わる時間：公式の時刻か、2人以上の投稿があった前回だけ（推測は書かない）
  if (o.ends?.length) {
    const fin = o.sports ? '試合終了' : '終演', of = o.ends.filter((s) => s.official), ps = o.past?.shows.filter((x) => x.n > 1) ?? [], day = (d: string) => `${Number(d.slice(5, 7))}月${Number(d.slice(8, 10))}日`;
    out.push({ q: `${n}は何時に終わりますか？`, a: `${o.ends.map((s) => hmOf(s.start)).join('と')}に始まります。${of.length ? `公式の案内では、${of.map((s) => hmOf(s.official)).join('と')}に${fin}の予定です。` : `公式の${fin}時刻は確認できていません。`}${ps.length ? `${o.past!.same ? '' : `前回（${o.past!.venue}）の`}${day(o.past!.date)}は、来場者の投稿では${ps.map((x) => `${hmOf(x.end)}ごろ（${lengthOf(x.mins)}）`).join('と')}に${fin}でした。` : ''}終わるころ、来場者の投稿でこのページに出ます。` });
  }
  const shops = (ev.goods_shops ?? '').split(/[／\n]/).map((x) => x.trim()).filter(Boolean);
  if (o.goods && shops.length > 0 && shops.every(isPickup)) {
    out.push({ q: `${n}のグッズ受け取りの列はわかりますか？`, a: `${ev.goods_note ? `${clip(ev.goods_note, 60)}。` : ''}開催日に、来場者が投稿した受け取りの列（すぐ受け取れる・少し並ぶ・長い列）を、このページで確認できます。投稿がまだ無いときは出ません。` });
  } else if (o.goods) {
    const line = isSoccer({ name: n, genre_slug: 'sports' }); // サッカーは列だけ
    out.push({ q: `${n}のグッズ売り場はどこですか？何時からですか？`, a: `${shops.length ? `公式の案内では、売り場は${shops.join('、')}です。` : '売り場の場所は、まだ確認できていません。'}${ev.goods_note ? `${clip(ev.goods_note, 60)}。` : shops.length ? '' : '公式サイトをご確認ください。'}` });
    out.push({ q: `${n}のグッズの列${line ? '' : '・売り切れ'}はわかりますか？`, a: `開催日に、来場者が投稿したグッズ売り場の列（並ばず買える・少し並ぶ・長い列）${line ? '' : 'と、売り切れの報告があった商品'}を、このページで確認できます。投稿がまだ無いときは出ません。` });
  }
  if (o.lockers) out.push({ q: `${o.lockers.floor.title ?? o.lockers.floor.venue}にコインロッカーはありますか？`, a: o.lockers.places.length ? `あります。会場の公式の案内では、${o.lockers.places.slice(0, 6).map((x) => x.name).join('、')}${o.lockers.places.length > 6 ? `など${o.lockers.places.length}か所` : ''}です。${o.lockers.info}。開催日は、来場者が投稿した空きの様子も確認できます。` : `会場の公式の案内では、コインロッカーはありません。${o.lockers.info ? `${o.lockers.info}。` : ''}` });
  if (o.toilets) out.push({ q: `${v}のトイレはどこですか？`, a: `館内のトイレ${o.toilets}か所の場所を、このページの館内図で確認できます。開催日は、来場者が投稿した列の様子も出ます。` });
  return out;
}

export function faqJsonLd(faq: Faq[], url: string) {
  return {
    '@context': 'https://schema.org', '@type': 'FAQPage', '@id': `${url}#faq`,
    mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
  };
}

/** 載っている駐車場・トイレの一覧（地図に位置のあるもの・近い順に各10件まで） */
export function facilitiesJsonLd(name: string, url: string, spots: Spot[], cats: Category[], center: [number, number] | null) {
  const slug = new Map(cats.map((c) => [c.id, c.slug]));
  const placed = spots.filter((s) => !s.generic && (s.lat || s.lng) && s.source !== 'user');
  const near = (k: string) => placed.filter((s) => slug.get(s.category_id) === k)
    .sort((a, b) => (center ? distM(center, [a.lat, a.lng]) - distM(center, [b.lat, b.lng]) : 0)).slice(0, 10);
  const items = [...near('parking').map((s) => ['ParkingFacility', s] as const), ...near('toilet').map((s) => ['PublicToilet', s] as const)];
  if (!items.length) return null;
  return {
    '@context': 'https://schema.org', '@type': 'ItemList', '@id': `${url}#facilities`, name: `${name}の会場周辺の駐車場・トイレ`,
    itemListElement: items.map(([type, s], i) => ({
      '@type': 'ListItem', position: i + 1,
      item: {
        '@type': type, name: label(s),
        ...(s.note ? { description: (s.source === 'official_temp' ? '公式の案内・' : '') + (s.source === 'official_temp' ? cleanNote(s.note) : s.note).slice(0, 80) } : {}),
        geo: { '@type': 'GeoCoordinates', latitude: s.lat, longitude: s.lng },
      },
    })),
  };
}

/** ページそのもの（更新日・言語・運営）。AI検索が情報の新しさと出どころを判断しやすいように */
export function webPageJsonLd(o: { url: string; name: string; description: string; modified: number; about?: string }) {
  return {
    '@context': 'https://schema.org', '@type': 'WebPage', '@id': o.url, url: o.url, name: o.name, description: o.description, inLanguage: 'ja',
    dateModified: new Date(o.modified || Date.now()).toISOString(),
    isPartOf: { '@type': 'WebSite', '@id': `${siteUrl()}/#site`, name: 'イベナウ！', url: `${siteUrl()}/` },
    publisher: orgJsonLd(),
    ...(o.about ? { about: { '@id': o.about } } : {}),
  };
}
