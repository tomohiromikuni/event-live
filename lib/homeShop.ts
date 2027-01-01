/** 帰りの混雑の投稿の名前と言い方（画面でも使うので、会場のデータを読む lib/homeward.ts とは分ける） */
export const OUT_SHOP = 'q:out', stShop = (s: string) => `q:st:${s}`;
/** 帰りのシャトルバス（公式に運行の案内があるときだけ・駅と同じ混雑の言い方・運営者の依頼 2027-01-01） */
export const BUS_SHOP = 'q:st:シャトルバス', homeIcon = (shop: string) => (shop.startsWith(OUT_SHOP) ? 'exit' : shop === BUS_SHOP ? 'bus' : 'station');
/** 出口ごとの投稿（会場の図にあるゲート・lib/venueExits.ts） */
export const exShop = (name: string) => `${OUT_SHOP}:${name}`, isExit = (shop: string) => shop.startsWith(`${OUT_SHOP}:`), exitName = (shop: string) => shop.slice(OUT_SHOP.length + 1);
/** 出口（まとめて・ゲートごと） */
export const isOut = (shop: string) => shop === OUT_SHOP || isExit(shop);
export const isHomeShop = (shop: string) => isOut(shop) || shop.startsWith('q:st:');
/** 出口は「列」ではないので、言い方を変える */
export const OUT_LABELS: Record<string, string> = { none: 'すぐ出られる', some: '少し待つ', long: 'かなり待つ' };
/** 駅も「列」ではなく混雑のようす（運営者の依頼 2026-12-31・v26.3） */
export const ST_LABELS: Record<string, string> = { none: '空いている', some: '混んでいる', long: 'かなり混雑' };
/** 出口・駅の言い方（ほかの列なら undefined） */
/** 神社・お寺の屋台：列ではなく混雑のようす（空いている／混んでいる／かなり混雑・人数は聞かない・運営者の依頼 2027-01-01）。言葉は帰りの駅と同じ */
export const STALL_SHOP = 'q:stall';
export const homeLabel = (shop: string, value: string): string | undefined => (shop === STALL_SHOP ? ST_LABELS[value] : isOut(shop) ? OUT_LABELS[value] : isHomeShop(shop) ? ST_LABELS[value] : undefined);
export const homeOf = (shop: string) => (shop === OUT_SHOP ? { shop, icon: 'exit', title: '会場の出口', none: OUT_LABELS.none } : isExit(shop) ? { shop, icon: 'exit', title: `会場の出口（${exitName(shop)}）`, none: OUT_LABELS.none } : isHomeShop(shop) ? { shop, icon: homeIcon(shop), title: `帰りの${shop.slice(5)}`, none: ST_LABELS.none } : undefined);
