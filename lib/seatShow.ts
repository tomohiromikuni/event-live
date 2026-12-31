/** 席からの見え方：選ぶもの・まとめ方（画面でも使うので、会場のデータを読む lib/seatView.ts とは分ける） */
export const SEES = [{ value: 'good', label: 'よく見えた', color: '#15803d' }, { value: 'ok', label: 'ふつう', color: '#b45309' }, { value: 'bad', label: '見えにくい', color: '#dc2626' }] as const;
export const DEPTHS = ['前のほう', '真ん中', '後ろのほう'];
export const SEAT_TAGS = { glass: '表情は双眼鏡がほしい', screen: 'スクリーンが見やすい', whole: '全体がよく見える', pole: '機材や柱で見えない所あり', front: '前の人で見えにくい' } as const;
export type SeatTag = keyof typeof SEAT_TAGS;
export const cleanTags = (v: unknown): SeatTag[] => (Array.isArray(v) ? (Object.keys(SEAT_TAGS) as SeatTag[]).filter((k) => v.includes(k)) : []);

export type SeatRow = { event_id: number; name: string; day: string; area: string; side: string; depth: string; see: string; tags: string };
export type SeatGroup = { key: string; name: string; label: string; color: string; n: number; tags: string[]; show: string; day: string; now: boolean };
/** 同じ公演・同じ場所（階＋左右。左右が無ければ階＋前後）ごとに1行。意見がいちばん多いものを出し、同じ数で割れたら「人による」 */
export function seatGroups(rows: SeatRow[], eventId: number): SeatGroup[] {
  const m = new Map<string, SeatRow[]>();
  for (const r of rows) { const k = [r.event_id, r.area, r.side || r.depth].join('|'); m.set(k, [...(m.get(k) ?? []), r]); }
  return [...m].map(([key, l]) => {
    const c = SEES.map((s) => ({ s, n: l.filter((r) => r.see === s.value).length })).sort((a, b) => b.n - a.n), tie = c[0].n === c[1].n;
    // 左右でまとめたときの前後は、全員が同じときだけ書く
    const depth = l[0].depth && l.every((r) => r.depth === l[0].depth) ? l[0].depth : '';
    const tags = (Object.keys(SEAT_TAGS) as SeatTag[]).map((t) => ({ t, n: l.filter((r) => r.tags.split(',').includes(t)).length })).filter((x) => x.n).sort((a, b) => b.n - a.n).slice(0, 3);
    return { key, name: [l[0].area, l[0].side, depth].filter(Boolean).join('・'), label: tie ? '人による' : c[0].s.label, color: tie ? '#4b5563' : c[0].s.color, n: l.length,
      tags: tags.map((x) => SEAT_TAGS[x.t] + (l.length > 1 ? `（${x.n}人）` : '')), show: l[0].name, day: l.map((r) => r.day).sort().at(-1)!, now: l[0].event_id === eventId };
  });
}
