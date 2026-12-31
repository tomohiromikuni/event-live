/** 席からの見え方：選ぶもの・まとめ方（画面でも使うので、会場のデータを読む lib/seatView.ts とは分ける） */
import { cellKey, sideNow } from './seatMap';

export const SEES = [{ value: 'good', label: 'よく見えた', color: '#15803d' }, { value: 'ok', label: 'ふつう', color: '#b45309' }, { value: 'bad', label: '見えにくい', color: '#dc2626' }] as const;
export const SPLIT = { label: '人による', color: '#4b5563' };
/** 図の塗り（文字の札より明るい色） */
export const SEAT_FILL: Record<string, string> = { よく見えた: '#4fb36b', ふつう: '#f6b24a', 見えにくい: '#e8574f', 人による: '#b9bfcc' };
export const SEAT_TAGS = { glass: '表情は双眼鏡がほしい', screen: 'スクリーンが見やすい', whole: '全体がよく見える', pole: '機材や柱で見えない所あり', front: '前の人で見えにくい' } as const;
export type SeatTag = keyof typeof SEAT_TAGS;
export const cleanTags = (v: unknown): SeatTag[] => (Array.isArray(v) ? (Object.keys(SEAT_TAGS) as SeatTag[]).filter((k) => v.includes(k)) : []);

export type SeatRow = { event_id: number; name: string; day: string; area: string; side: string; depth: string; see: string; tags: string };
export type SeatGroup = { key: string; name: string; label: string; color: string; n: number; tags: string[] };
/** 1つの公演の見え方。cells＝図の区切りごと（図に無い前の投稿は、文字の一覧だけに出る） */
export type SeatShow = { id: number; name: string; day: string; now: boolean; n: number; cells: SeatGroup[] };
/** 公演ごと → 同じ場所（階・左右・前後）ごと。意見がいちばん多いものを出し、同じ数で割れたら「人による」。ちがう公演は混ぜない（ステージの場所が変わるため） */
export function seatShows(rows: SeatRow[], eventId: number): SeatShow[] {
  const by = <K,>(l: SeatRow[], f: (r: SeatRow) => K) => { const m = new Map<K, SeatRow[]>(); for (const r of l) m.set(f(r), [...(m.get(f(r)) ?? []), r]); return [...m]; };
  return by(rows.map((r) => ({ ...r, side: sideNow(r.side) })), (r) => r.event_id).map(([id, all]) => ({
    id, name: all[0].name, day: all.map((r) => r.day).sort().at(-1)!, now: id === eventId, n: all.length,
    cells: by(all, cellKey).map(([key, l]) => {
      const c = SEES.map((s) => ({ s, n: l.filter((r) => r.see === s.value).length })).sort((a, b) => b.n - a.n), tie = c[0].n === c[1].n;
      const tags = (Object.keys(SEAT_TAGS) as SeatTag[]).map((t) => ({ t, n: l.filter((r) => r.tags.split(',').includes(t)).length })).filter((x) => x.n).sort((a, b) => b.n - a.n).slice(0, 3);
      return { key, name: [l[0].area, l[0].side, l[0].depth].filter(Boolean).join('・'), label: tie ? SPLIT.label : c[0].s.label, color: tie ? SPLIT.color : c[0].s.color, n: l.length, tags: tags.map((x) => SEAT_TAGS[x.t] + (l.length > 1 ? `（${x.n}人）` : '')) };
    }).sort((a, b) => b.n - a.n),
  }));
}
