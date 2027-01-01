import { GOODS_OPTIONS, isIndoorShow } from './goods';
import { homeLabel, homeOf, STALL_SHOP } from './homeShop';

/**
 * 入場の列・参拝の列（運営者の依頼 2026-12-28・v23.77）。グッズの列と同じしくみ・同じ表（goods_reports の shop を「q:gate」「q:pray」）。
 * 地図には出さない（入口・並ぶ場所は催しごとに変わり、公式でも分からないことが多いため、場所は書かない）。ボタンは開催日だけ。
 * 入場＝ライブ・スタジアムの試合・展示場の催し、参拝＝初詣・除夜の鐘・十日えびす・節分などの寺社の行事。
 */
export const QUEUES = {
  gate: { shop: 'q:gate', icon: 'gate', title: '入場の列', none: 'すぐ入れる' },
  pray: { shop: 'q:pray', icon: 'pray', title: '参拝の列', none: 'すぐ参拝できる' },
  amulet: { shop: 'q:amulet', icon: 'amulet', title: 'お守りの列', none: 'すぐ買える' },
  stall: { shop: STALL_SHOP, icon: 'stall', title: '屋台の混雑', none: '空いている' },
} as const;
export type QueueKind = keyof typeof QUEUES;
/** そのページに出す列（寺社の行事は、参拝のほかに お守り・屋台も＝運営者の依頼 2027-01-01・v29.2。屋台は「飲食・屋台の混雑は扱わない」の例外） */
export const queueKinds = (k: QueueKind): QueueKind[] => (k === 'pray' ? ['pray', 'amulet', 'stall'] : [k]);
export const isQueueShop = (shop: string) => shop.startsWith('q:');
/** 列の名前と「空いている」の言い方（帰りの混雑＝会場の出口・駅も） */
export const queueOf = (shop: string) => Object.values(QUEUES).find((x) => x.shop === shop) ?? homeOf(shop);
export const queueOptions = (k: QueueKind) => GOODS_OPTIONS.map((o) => ({ ...o, label: homeLabel(QUEUES[k].shop, o.value) ?? (o.value === 'none' ? QUEUES[k].none : o.label) }));

const PRAY_RE = /初詣|初もうで|初参り|元旦祭|歳旦祭|元朝|除夜|十日えびす|十日戎|えべっさん|初えびす|節分|初午|初大師|初観音|初不動|酉の市|七五三|正月大祭/;
/** そのイベントに出す列（どちらか1つ・無ければ null） */
export function queueFor(e: { name: string; genre_slug: string; venue_name: string | null; start_date: string; end_date: string }): 'gate' | 'pray' | null {
  if ((Date.parse(e.end_date) - Date.parse(e.start_date)) / 86400_000 > 40 || /花火|駅伝|マラソン/.test(e.name)) return null;
  if (PRAY_RE.test(e.name)) return 'pray';
  return isIndoorShow(e) ? 'gate' : null;
}
