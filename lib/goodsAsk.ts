import 'server-only';
import { q } from './db';
import { addDays, todayJST } from './dates';
import { hasGoods, isSoccer } from './goods';
import { floorOf, hallNoFloor, isHallGenre } from './hall';

export type GoodsAsk = { id: number; slug: string; name: string; venue_name: string; prefecture: string; start_date: string; end_date: string; genre_slug: string; goods_on: number; goods_shops: string; goods_find_n: number; goods_find_url: string; goods_src: string; goods_manual: number };

/**
 * グッズの商品名を自動で取れなかった公演（運営者の依頼 2026-12-28「取得できないやつがあったら、確認してくださいとしてスマホの管理画面に」）。
 * 開催10日前から。まだ自動で探していないもの（これから探すもの）は、前の日になるまで出さない。「もう出さない」を押したものは除く。
 */
export async function goodsToAsk(): Promise<GoodsAsk[]> {
  const today = todayJST();
  return (await q<GoodsAsk>(`SELECT e.id, e.slug, e.name, e.venue_name, e.prefecture, e.start_date, e.end_date, g.slug AS genre_slug, e.goods_on, e.goods_shops, e.goods_find_n, e.goods_find_url, e.goods_src, e.goods_manual
    FROM events e JOIN genres g ON g.id = e.genre_id
    WHERE e.published = 1 AND e.is_sample = 0 AND e.status = 'scheduled' AND (e.goods_items = '' OR e.goods_tip = 1) AND e.goods_ask_off = 0 AND e.end_date >= $1 AND e.start_date <= $2
      AND g.slug IN ('music', 'sports') AND (e.goods_find_n > 0 OR e.goods_manual = 1 OR e.start_date <= $3)
    ORDER BY e.start_date, e.id LIMIT 60`, [today, addDays(today, 10), addDays(today, 1)]))
    .filter((e) => hasGoods(e) && !isSoccer(e) && isHallGenre(e) && (floorOf(e) || hallNoFloor(e)));
}
