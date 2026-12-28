import 'server-only';
import { one, q } from './db';
import { isOngoing, todayJST } from './dates';
import { currentNotices, stopsToday } from './orgNotice';
import { getOrCreateClientId, ipHash, LIMITS, waitText } from './posting';
import { currentClientId } from './contrib';
import { GOODS_OPTIONS, GOODS_PEOPLE, GOODS_SIZES, GOODS_SOLD, goodsItems, goodsShops, hasGoods, type GoodsReport } from './goods';

const SALT = process.env.IP_HASH_SALT || process.env.ADMIN_SECRET || 'evenow-who';
const row = `id, shop, value, item, size, people, created_at, substr(md5(client_id || $3), 1, 10) AS who`;
const full = (r: Omit<GoodsReport, 'label' | 'level'>): GoodsReport => {
  const o = [...GOODS_OPTIONS, GOODS_SOLD].find((x) => x.value === r.value) ?? GOODS_OPTIONS[0];
  return { ...r, created_at: Number(r.created_at), label: o.label, level: o.level };
};

const dayStart = () => Date.parse(`${todayJST()}T00:00:00+09:00`);
/** 直近90分の列の投稿と、今日の「売り切れが出ている」（匿名IDは返さない） */
export async function recentGoods(eventId: number): Promise<GoodsReport[]> {
  return (await q<GoodsReport>(`SELECT ${row} FROM goods_reports WHERE event_id = $1 AND hidden = 0 AND (created_at >= $2 OR (value = 'soldout' AND created_at >= $4)) ORDER BY created_at DESC LIMIT 600`,
    [eventId, Date.now() - 90 * 60_000, SALT, dayStart()])).map(full);
}

type Res = { ok: true; report: GoodsReport; mine?: Record<string, string> } | { ok: false; error: string };
/** 列の投稿。決まりはトイレ・駐車場と同じ（同じ売り場は1分に1回・短時間の大量投稿は止める） */
export async function postGoods(eventId: number, shop: string, value: string): Promise<Res> {
  const e = await one<{ name: string; genre_slug: string; venue_name: string; start_date: string; end_date: string; status: string; goods_on: number; goods_shops: string }>(
    `SELECT e.name, g.slug AS genre_slug, e.venue_name, e.start_date, e.end_date, e.status, e.goods_on, e.goods_shops
     FROM events e JOIN genres g ON g.id = e.genre_id WHERE e.id = $1 AND e.published = 1`, [eventId]);
  const opt = [...GOODS_OPTIONS, GOODS_SOLD].find((o) => o.value === value);
  if (!e || !opt || !hasGoods(e)) return { ok: false, error: '投稿できませんでした' };
  const shops = goodsShops(e.goods_shops);
  if (shops.length ? !shops.includes(shop) : shop !== '') return { ok: false, error: '売り場の案内が変わりました。ページを読み直してください' };
  if (e.status !== 'scheduled') return { ok: false, error: 'このイベントは中止・延期のため投稿できません' };
  if (!isOngoing(e.start_date, e.end_date)) return { ok: false, error: '投稿は開催日だけ受け付けています' };
  if (stopsToday(await currentNotices(eventId))) return { ok: false, error: '主催者のお知らせ（今日は中止・終了）が出ているため、投稿できません' };
  const cid = await getOrCreateClientId(), iph = await ipHash(), now = Date.now();
  // 売り切れは1人1日1回（もう押していれば、その投稿を返すだけ）
  if (value === GOODS_SOLD.value) {
    const had = await one<GoodsReport>(`SELECT ${row} FROM goods_reports WHERE client_id = $1 AND event_id = $2 AND shop = $4 AND value = 'soldout' AND item = '' AND hidden = 0 AND created_at >= $5 LIMIT 1`, [cid, eventId, SALT, shop, dayStart()]);
    if (had) return { ok: true, report: full(had), mine: Object.fromEntries((await q<{ item: string; size: string }>("SELECT item, size FROM goods_reports WHERE client_id = $1 AND event_id = $2 AND shop = $3 AND item <> '' AND hidden = 0 AND created_at >= $4", [cid, eventId, shop, dayStart()])).map((r) => [r.item, r.size])) };
  }
  const last = value === GOODS_SOLD.value ? undefined : await one<{ at: number }>("SELECT created_at AS at FROM goods_reports WHERE client_id = $1 AND event_id = $2 AND shop = $3 AND value <> 'soldout' ORDER BY created_at DESC LIMIT 1", [cid, eventId, shop]);
  if (last && now - Number(last.at) < LIMITS.sameSpotIntervalSec * 1000) return { ok: false, error: `同じ場所への投稿は1分あけてください（${waitText(LIMITS.sameSpotIntervalSec - (now - Number(last.at)) / 1000)}）` };
  const n = await one<{ c: number; i: number }>("SELECT COUNT(*) FILTER (WHERE client_id = $1)::int AS c, COUNT(*) FILTER (WHERE ip_hash = $2)::int AS i FROM goods_reports WHERE created_at >= $3 AND item = '' AND (client_id = $1 OR ip_hash = $2)",
    [cid, iph, now - LIMITS.perClientWindowMin * 60_000]);
  if ((n?.c ?? 0) >= LIMITS.perClientMax || (n?.i ?? 0) >= LIMITS.perIpMax) return { ok: false, error: '短時間の投稿が多すぎます。少し待ってから押してください' };
  const r = await one<GoodsReport>(`INSERT INTO goods_reports (event_id, shop, value, client_id, ip_hash, created_at) VALUES ($1, $2, $4, $5, $6, $7) RETURNING ${row}`, [eventId, shop, SALT, value, cid, iph, now]);
  return { ok: true, report: full(r!) };
}

/** 売り切れの商品を選ぶ・取り消す：「売り切れあり」を押した本人だけ・公式の商品名だけ・1人1日1つずつ */
export async function setGoodsItem(id: number, item: string, size: string, on: boolean): Promise<{ ok: boolean; event_id?: number; report?: GoodsReport; removed?: number }> {
  const cid = await currentClientId();
  if (!cid) return { ok: false };
  const p = await one<{ event_id: number; shop: string; goods_items: string }>("SELECT r.event_id, r.shop, e.goods_items FROM goods_reports r JOIN events e ON e.id = r.event_id WHERE r.id = $1 AND r.client_id = $2 AND r.value = 'soldout' AND r.item = '' AND r.hidden = 0 AND r.created_at >= $3 AND e.published = 1", [id, cid, dayStart()]);
  const it = p && goodsItems(p.goods_items).find((x) => x.name === item);
  if (!p || !it || (on && (it.sized ? !GOODS_SIZES.some((z) => z.value === size) : size !== ''))) return { ok: false };
  if (!on) {
    const d = await one<{ id: number }>('DELETE FROM goods_reports WHERE client_id = $1 AND event_id = $2 AND shop = $3 AND item = $4 AND hidden = 0 AND created_at >= $5 RETURNING id', [cid, p.event_id, p.shop, item, dayStart()]);
    return { ok: true, event_id: p.event_id, removed: d?.id };
  }
  const had = await one<GoodsReport>(`SELECT ${row} FROM goods_reports WHERE client_id = $1 AND event_id = $2 AND shop = $4 AND item = $5 AND created_at >= $6 LIMIT 1`, [cid, p.event_id, SALT, p.shop, item, dayStart()]);
  const r = had
    ? had.size === size ? had : await one<GoodsReport>(`UPDATE goods_reports SET size = $1, created_at = $2 WHERE id = $4 RETURNING ${row}`, [size, Date.now(), SALT, had.id])
    : await one<GoodsReport>(`INSERT INTO goods_reports (event_id, shop, value, item, size, client_id, ip_hash, created_at) VALUES ($1, $2, 'soldout', $4, $8, $5, $6, $7) RETURNING ${row}`, [p.event_id, p.shop, SALT, item, cid, await ipHash(), Date.now(), size]);
  return { ok: true, event_id: p.event_id, report: full(r!) };
}

/** 「長い列」の人数（任意）：いま投稿した本人だけ・10分以内 */
export async function setGoodsPeople(id: number, people: number): Promise<{ ok: boolean; event_id?: number }> {
  const cid = await currentClientId();
  if (!cid || !GOODS_PEOPLE.some((p) => p.value === people)) return { ok: false };
  const r = await one<{ event_id: number }>("UPDATE goods_reports SET people = $1 WHERE id = $2 AND client_id = $3 AND value = 'long' AND created_at >= $4 RETURNING event_id", [people, id, cid, Date.now() - 600_000]);
  return r ? { ok: true, event_id: r.event_id } : { ok: false };
}
