import { distM } from './fromMe';
import type { Spot } from './types';
import { floorToilet } from './venueFloor';

/**
 * 同じ種類の施設が同じ場所（40m以内）に重なっていたら、1つだけ出す（運営者の判断・2026-12）。
 * 優先：公式の臨時・仮設（新しく読んだものほど優先＝前日の読み直しが最優先）＞ ガイドマップ ＞ 地図データ（常設）。
 * 来場者の投稿があるものは消さない（投稿が見えなくならないように）。来場者の場所の報告（user）はそのまま。
 * 公式の臨時・仮設は、名前の最後のかっこ書き（「（上段）」など）を除いて同じ名前なら、位置が分からなくても1つにまとめる
 * （運営者の依頼 2026-12：「狭山池北堤駐車場（上段）」と「狭山池北堤駐車場」が2件出ていた）。「臨時駐車場（A小学校）」のように
 * かっこの外が種類の言葉だけのもの、「○○公園（北）」「（南）」のように書き分けているものはまとめない。残すのは 位置が分かるもの＞名前の長い（詳しい）もの＞新しいもの。
 */
const NEAR_M = 40;
const rank = (s: Spot) => (s.source === 'official_temp' ? 0 : s.source === 'guide' || s.source === 'venue' ? 1 : s.source === 'osm' ? 2 : 3);

const baseName = (n: string) => n.normalize('NFKC').replace(/\s*\([^()]*\)\s*$/, '').replace(/[\s・]/g, '');
const GENERIC = /第?\d+|臨時|仮設|特設|駐車場|パーキング|トイレ|シャトルバス|バス|乗り場|のりば|会場|イベント/g;

function sameNameTemps(spots: Spot[], reported: Set<number>): Set<number> {
  const placed = (s: Spot) => !s.generic && !!(s.lat || s.lng);
  const groups = new Map<string, Spot[]>();
  for (const s of spots) {
    if (s.source !== 'official_temp') continue;
    const b = baseName(s.name);
    if (b.replace(GENERIC, '').length < 2) continue;
    const k = `${s.category_id}:${b}`;
    groups.set(k, [...(groups.get(k) ?? []), s]);
  }
  const drop = new Set<number>();
  for (const g of groups.values()) {
    if (g.length < 2) continue;
    g.sort((a, b) => Number(placed(b)) - Number(placed(a)) || b.name.length - a.name.length || b.id - a.id);
    const suf = (s: Spot) => s.name.normalize('NFKC').match(/\(([^()]*)\)\s*$/)?.[1]?.trim() ?? '';
    const kinds = new Set(g.map(suf).filter(Boolean));
    // 「○○公園（北）」「○○公園（南）」のように別の場所を書き分けているものは、それぞれ残す（かっこの無いものだけ外す）
    const seen = new Set<string>();
    for (const s of g) {
      const k = kinds.size > 1 ? suf(s) : '*';
      const extra = kinds.size > 1 && !k && placed(s); // 書き分けがあるとき、かっこの無いものは位置が分かっていれば残す
      if ((seen.has(k) || (kinds.size > 1 && !k)) && !extra && !reported.has(s.id)) drop.add(s.id);
      seen.add(k);
    }
  }
  return drop;
}

export function dedupeSpots(all: Spot[], reported: Set<number>): Spot[] {
  const same = sameNameTemps(all, reported);
  const spots = all.filter((s) => !same.has(s.id));
  const placed = (s: Spot) => !s.generic && !!(s.lat || s.lng);
  // 館内（階のある所）のトイレは、同じ場所の別の階・別のホールのことがあるのでまとめない
  // 強いもの（優先の高い順・同じなら新しい順＝id の大きい順）から置いていき、近くに同じ種類がもう置かれていれば外す
  const order = spots.filter((s) => placed(s) && s.source !== 'user' && !(s.source === 'venue' && floorToilet(s.ext_id)?.floor)).sort((a, b) => rank(a) - rank(b) || b.id - a.id);
  const kept: Spot[] = [], drop = new Set<number>();
  for (const s of order) {
    const dup = kept.some((k) => k.category_id === s.category_id && distM([k.lat, k.lng], [s.lat, s.lng]) < NEAR_M);
    if (dup && !reported.has(s.id)) drop.add(s.id);
    else kept.push(s);
  }
  return spots.filter((s) => !drop.has(s.id));
}
