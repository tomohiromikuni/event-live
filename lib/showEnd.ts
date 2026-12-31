import type { GoodsReport } from './goods';

/**
 * 公演・試合の終わった時刻（運営者の依頼 2026-12-31・v28.4「終わる時間を知りたい人が多い」「次回の予測に役立つので、ぜひ教えてください」）。
 * 帰りの時間帯だけ時刻を10分刻みで選んでもらう。グッズの列と同じ表（goods_reports の shop を「q:end」・people に何分前か）＝今日の投稿で見て消せる。
 * もう時刻が出ていれば「合っている」か、時刻を直して投稿＝最初の人の時刻がずれていても、次の人が直せる（運営者の依頼・同日）。
 * 画面でも使うので、サーバーだけのものは読まない。
 */
export const END_SHOP = 'q:end', END_VALUE = 'end', /** 10分刻み */ END_STEP = 600_000;
/** その日の1公演。next＝次の開演（無ければ、始まりから14時間）・official＝公式の終演時刻（無ければ 0） */
export type Show = { start: number; next: number; official: number };
/** いちばん最近の、同じ出演者・同じ催しの終わった時刻 */
export type PastEnd = { date: string; venue: string; same: boolean; shows: { end: number; mins: number; n: number }[] };
export const roundEnd = (t: number) => Math.round(t / END_STEP) * END_STEP;
export const endAt = (r: { created_at: number; people: number }) => r.created_at - r.people * 60_000;
export const inShow = (s: Show, t: number) => t > s.start + 30 * 60_000 && t < s.next;
/** 1人1つ（新しいほう）の答えの真ん中を、10分きざみに（2人で割れたら早いほう＝押すのが遅れる人のほうが多いため）。n＝その時刻と10分以内で合っている人の数 */
export function endOf(list: GoodsReport[], s: Show): { at: number; n: number } | null {
  const m = new Map<string, GoodsReport>();
  for (const r of list) if (r.shop === END_SHOP && inShow(s, endAt(r)) && (m.get(r.who)?.created_at ?? 0) < r.created_at) m.set(r.who, r);
  const t = [...m.values()].map(endAt).sort((a, b) => a - b);
  if (!t.length) return null;
  const at = roundEnd(t[(t.length - 1) >> 1]);
  return { at, n: t.filter((x) => Math.abs(x - at) <= 10 * 60_000).length };
}
export const hmOf = (t: number) => new Date(t + 9 * 3600_000).toISOString().slice(11, 16).replace(/^0(\d)/, '$1');
export const lengthOf = (mins: number) => { const r = Math.round(mins / 5) * 5, h = Math.floor(r / 60), m = r % 60; return `約${h ? `${h}時間` : ''}${m ? `${m}分` : ''}`; };
