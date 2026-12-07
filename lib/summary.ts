import { distM } from './fromMe';
import { goodVenueName } from './venues';
import type { Category, Spot } from './types';

/**
 * 「駐車場・トイレのまとめ」の文章（検索で「イベント名＋駐車場／トイレ」と調べた人への答え）。
 * 載っているデータ（地図の施設・公式の案内）だけで作る。推測で書き足さない。数字は実際の件数・距離・台数だけ。
 */
type Ev = { name: string; venue_name: string; lat: number; lng: number; parking_info: string; shuttle_info: string; toilet_info: string; traffic_info: string };

const fmt = (m: number) => (m < 1000 ? `約${Math.max(50, Math.round(m / 50) * 50)}m` : `約${(m / 1000).toFixed(1)}km`);
const label = (s: Spot) => s.name.replace(/（会場から[^）]*）$/, '').trim();
const plain = (s: Spot) => /^(駐車場|トイレ)$/.test(label(s)); // 名前の無い施設

export function crowdSummary(ev: Ev, spots: Spot[], cats: Category[]): { parking: string[]; toilet: string[] } | null {
  const slug = new Map(cats.map((c) => [c.id, c.slug]));
  const center: [number, number] | null = ev.lat || ev.lng ? [ev.lat, ev.lng] : null;
  // 場所を並べた会場名・長い会場名は文の中では「会場」と書く（同じ言葉のくり返しで読みにくくなるため・2026-12）
  const venue = goodVenueName(ev.venue_name) ? ev.venue_name : '会場';
  const of = (k: string) => spots.filter((s) => slug.get(s.category_id) === k && s.source !== 'user' && !(s.generic && s.source !== 'official_temp'));
  const placed = (s: Spot) => !s.generic && !!(s.lat || s.lng);
  const dist = (s: Spot) => (center && placed(s) ? distM(center, [s.lat, s.lng]) : Infinity);
  const near = (list: Spot[]) => [...list].sort((a, b) => dist(a) - dist(b));
  // 公式の案内でも「常設」のもの（駅のトイレ・ふだんの駐車場）は臨時・仮設として書かない（2026-12）
  const tmp = (s: Spot) => s.source === 'official_temp' && !/常設/.test(s.note);

  const parking: string[] = [];
  const pk = of('parking');
  const pkTemp = pk.filter(tmp);
  const pkPerm = near(pk.filter((s) => !tmp(s) && placed(s)));
  if (pkTemp.length) parking.push(`公式の案内では、臨時駐車場として${pkTemp.slice(0, 3).map(label).join('・')}${pkTemp.length > 3 ? ` など${pkTemp.length}か所` : ''}が案内されています。`);
  if (pkPerm.length && center) {
    const named = pkPerm.filter((s) => !plain(s)).slice(0, 3);
    const desc = (s: Spot) => {
      const n = s.note;
      const fee = n.match(/料金：[^・]+/)?.[0]?.replace('料金：', '') ?? (/有料/.test(n) ? '有料' : /無料/.test(n) ? '無料' : '');
      const extra = [fee, n.match(/約\d+台/)?.[0] ?? ''].filter(Boolean).join('・');
      return `${label(s)}（${fmt(dist(s))}${extra ? `・${extra}` : ''}）`;
    };
    parking.push(`${venue}の周りには常設の駐車場が${pkPerm.length}か所あります${named.length ? `。${venue}から近いところでは${named.map(desc).join('、')}があります` : `。いちばん近いものは${venue}から${fmt(dist(pkPerm[0]))}です`}。`);
  }
  if (ev.parking_info.trim()) parking.push('駐車場についての公式の案内も、駐車場のタブに載せています。');
  if (ev.traffic_info.trim()) parking.push('交通規制の案内があります（駐車場のタブ）。');
  if (ev.shuttle_info.trim()) parking.push('シャトルバスの運行の案内があります（シャトルバスのタブ）。');

  const toilet: string[] = [];
  const tl = of('toilet');
  const tlTemp = tl.filter(tmp);
  const shopT = (s: Spot) => /^(コンビニ|駅|スーパー|デパート・商業施設|道の駅・SA\/PA|公共施設)のトイレ/.test(s.note);
  const tlAll = near(tl.filter((s) => !tmp(s) && placed(s)));
  const tlPerm = tlAll.filter((s) => !shopT(s));
  const conv = tlAll.filter((s) => /^コンビニのトイレ/.test(s.note)).length;
  if (tlTemp.length) toilet.push(`仮設トイレは、公式の案内で${tlTemp.slice(0, 3).map(label).join('・')}${tlTemp.length > 3 ? ` など${tlTemp.length}か所` : ''}が案内されています。`);
  if (tlPerm.length && center) {
    const within500 = tlPerm.filter((s) => dist(s) <= 500).length;
    const wheel = tlPerm.filter((s) => /車いす/.test(s.note)).length;
    toilet.push(`${venue}の周りには公衆トイレなどが${tlPerm.length}か所あり、いちばん近いものは${venue}から${fmt(dist(tlPerm[0]))}です${within500 ? `（500m以内に${within500}か所）` : ''}${wheel ? `。うち${wheel}か所は車いす対応です` : ''}。`);
  }
  const store = tlAll.filter((s) => /^(スーパー|デパート・商業施設)のトイレ/.test(s.note)).length;
  const fac = tlAll.filter((s) => /^(駅|道の駅・SA\/PA|公共施設)のトイレ/.test(s.note)).length;
  if (fac) toilet.push(`駅・道の駅・役所などの、だれでも使えるトイレも${fac}か所載せています（駅は改札の中のことがあります）。`);
  const shops = [conv ? `コンビニ${conv}か所` : '', store ? `スーパー・商業施設${store}か所` : ''].filter(Boolean).join('、');
  if (shops) toilet.push(`近くの${shops}も地図に載せています（トイレはお店の判断で使えないことがあります）。`);
  if (ev.toilet_info.trim()) toilet.push('トイレについての公式の案内も、トイレのタブに載せています。');

  if (!parking.length && !toilet.length) return null;
  return { parking, toilet };
}
