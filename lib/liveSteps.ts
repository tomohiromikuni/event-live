import type { GoodsReport } from './goods';

/**
 * ライブ・試合のページで足した、列のほかの投稿（運営者の依頼・見本で決定 2027-01-01・v29.2）。
 * 「何分くらい並んだか（買えた人）」「入場が始まった」「何分遅れで始まったか」。グッズの列と同じ表（goods_reports の shop を下の名前・people に分）＝今日の投稿で見て消せる。
 * 並んだ時間は、並び終わった人の実際の時間だけ（列を見ての目測は聞かない＝「分の数字は使わない」の例外）。画面でも使うので、サーバーだけのものは読まない。
 */
export const WAIT_SHOP = 'q:wait', OPEN_SHOP = 'q:open', START_SHOP = 'q:start';
export const isStepShop = (s: string) => s === WAIT_SHOP || s === OPEN_SHOP || s === START_SHOP;
export const WAITS = [10, 30, 60, 90, 120, 180], LATES = [0, 5, 10, 15, 20, 30];
/** まだ始まらない（people に入れる） */
export const NOT_YET = -1;
export const waitLabel = (n: number) => (n >= 180 ? '3時間以上' : n < 60 ? `${n}分くらい` : `${Math.floor(n / 60)}時間${n % 60 ? '半' : 'くらい'}`);
export const lateLabel = (n: number) => (n === NOT_YET ? 'まだ始まらない' : n === 0 ? '時間どおり' : `${n}分${n >= 30 ? '以上' : ''}遅れ`);
export const stepTitle = (s: string) => (s === WAIT_SHOP ? '🛍️ グッズで並んだ時間' : s === OPEN_SHOP ? '🚪 入場' : '🎵 開演');
export const stepLabel = (r: { shop: string; people: number }) => (r.shop === WAIT_SHOP ? waitLabel(r.people) : r.shop === OPEN_SHOP ? '始まった' : lateLabel(r.people));
/** 入場が始まったと押せる時間帯：開場の1時間前（開場の時刻が分からなければ、始まりの3時間前）から始まりまで */
export const openFrom = (start: number, open: number) => (open || start - 2 * 3600_000) - 3600_000;
/** 開演の投稿を受け付けるのは、始まりから3時間半 */
export const START_MS = 3.5 * 3600_000;

const latest = (list: GoodsReport[], f: (r: GoodsReport) => boolean) => {
  const m = new Map<string, GoodsReport>();
  for (const r of list) if (f(r) && (m.get(r.who)?.created_at ?? 0) < r.created_at) m.set(r.who, r);
  return [...m.values()];
};
/** 1人1つの答えの真ん中（割れたら少ないほう） */
const mid = (l: number[]) => [...l].sort((a, b) => a - b)[(l.length - 1) >> 1];
/** グッズで並んだ時間（1時間以内の投稿） */
export function waitNow(list: GoodsReport[], now: number): { mins: number; n: number; at: number } | null {
  const l = latest(list, (r) => r.shop === WAIT_SHOP && now - r.created_at < 3600_000);
  return l.length ? { mins: mid(l.map((r) => r.people)), n: l.length, at: Math.max(...l.map((r) => r.created_at)) } : null;
}
/** 入場が始まったか（その公演の分・at＝最初の投稿の時刻） */
export function openedAt(list: GoodsReport[], start: number, open: number): { at: number; n: number } | null {
  const l = latest(list, (r) => r.shop === OPEN_SHOP && r.created_at >= openFrom(start, open) && r.created_at < start + 1800_000);
  return l.length ? { at: Math.min(...l.map((r) => r.created_at)), n: l.length } : null;
}
/** 何分遅れで始まったか。まだ誰も「始まった」と言っていないあいだは、15分以内の「まだ始まらない」（late が NOT_YET） */
export function startedAt(list: GoodsReport[], start: number, next: number, now: number): { late: number; n: number; at: number } | null {
  const l = latest(list, (r) => r.shop === START_SHOP && r.created_at >= start - 300_000 && r.created_at < Math.min(next, start + START_MS)), on = l.filter((r) => r.people !== NOT_YET);
  if (on.length) { const late = mid(on.map((r) => r.people)); return { late, n: on.filter((r) => Math.abs(r.people - late) <= 5).length, at: Math.max(...on.map((r) => r.created_at)) }; }
  const no = l.filter((r) => now - r.created_at < 900_000);
  return no.length ? { late: NOT_YET, n: no.length, at: Math.max(...no.map((r) => r.created_at)) } : null;
}
/** グッズ・入場の列のカードの投稿が変わったときの合図（いちばん上の行をすぐ変える） */
export const LIST_EVENT = 'evenow:mine';
export const tellList = (key: 'goods' | 'gate' | 'home', list: GoodsReport[]) => { dispatchEvent(new CustomEvent(LIST_EVENT, { detail: { key, list } })); };
