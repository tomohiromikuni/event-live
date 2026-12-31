/** 帰りの混雑の投稿の名前と言い方（画面でも使うので、会場のデータを読む lib/homeward.ts とは分ける） */
export const OUT_SHOP = 'q:out', stShop = (s: string) => `q:st:${s}`;
/** 出口ごとの投稿（会場の図にあるゲート・lib/venueExits.ts） */
export const exShop = (name: string) => `${OUT_SHOP}:${name}`, isExit = (shop: string) => shop.startsWith(`${OUT_SHOP}:`), exitName = (shop: string) => shop.slice(OUT_SHOP.length + 1);
/** 出口（まとめて・ゲートごと） */
export const isOut = (shop: string) => shop === OUT_SHOP || isExit(shop);
export const isHomeShop = (shop: string) => isOut(shop) || shop.startsWith('q:st:');
/** 出口は「列」ではないので、言い方を変える */
export const OUT_LABELS: Record<string, string> = { none: 'すぐ出られる', some: '少し待つ', long: 'かなり待つ' };
export const homeOf = (shop: string) => (shop === OUT_SHOP ? { shop, icon: '🚪', title: '会場の出口', none: OUT_LABELS.none } : isExit(shop) ? { shop, icon: '🚪', title: `会場の出口（${exitName(shop)}）`, none: OUT_LABELS.none } : isHomeShop(shop) ? { shop, icon: '🚉', title: `帰りの${shop.slice(5)}`, none: 'すぐ入れる' } : undefined);
