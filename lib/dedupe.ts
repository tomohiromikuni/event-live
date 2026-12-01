import { distM } from './fromMe';
import type { Spot } from './types';

/**
 * 同じ種類の施設が同じ場所（40m以内）に重なっていたら、1つだけ出す（運営者の判断・2026-12）。
 * 優先：公式の臨時・仮設（新しく読んだものほど優先＝前日の読み直しが最優先）＞ ガイドマップ ＞ 地図データ（常設）。
 * 来場者の投稿があるものは消さない（投稿が見えなくならないように）。来場者の場所の報告（user）はそのまま。
 */
const NEAR_M = 40;
const rank = (s: Spot) => (s.source === 'official_temp' ? 0 : s.source === 'guide' ? 1 : s.source === 'osm' ? 2 : 3);

export function dedupeSpots(spots: Spot[], reported: Set<number>): Spot[] {
  const placed = (s: Spot) => !s.generic && !!(s.lat || s.lng);
  // 強いもの（優先の高い順・同じなら新しい順＝id の大きい順）から置いていき、近くに同じ種類がもう置かれていれば外す
  const order = spots.filter((s) => placed(s) && s.source !== 'user').sort((a, b) => rank(a) - rank(b) || b.id - a.id);
  const kept: Spot[] = [], drop = new Set<number>();
  for (const s of order) {
    const dup = kept.some((k) => k.category_id === s.category_id && distM([k.lat, k.lng], [s.lat, s.lng]) < NEAR_M);
    if (dup && !reported.has(s.id)) drop.add(s.id);
    else kept.push(s);
  }
  return spots.filter((s) => !drop.has(s.id));
}
