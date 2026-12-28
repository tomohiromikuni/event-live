import 'server-only';
import { one, q } from './db';
import { todayJST } from './dates';
import { currentClientId } from './contrib';
import { checkNote } from './noticeOptions';
import { GOODS_SOLD, goodsItems, MAX_ITEMS } from './goods';

/**
 * 「なんの商品か教えてください」（運営者の依頼 2026-12-28・v23.90）：「売り切れあり」を押した人だけが書ける。
 * 書いた文字はそのまま出さず、スマホの管理ページで運営が確かめて「のせる」を押すと、商品の一覧に入る（うそ・宣伝・悪口を防ぐ）。
 */
export const TIP_MAX = 30;
const PER_DAY = 5;
const TIP_CAT = '来場者の投稿';
/** 商品名として使えない記号（一覧の区切り・サイズの書き方）を外す */
const clean = (s: string) => s.replace(/[／■\[\]［］\n]/g, ' ').replace(/[*+＊＋\s]+$/, '').replace(/\s+/g, ' ').trim();

export async function postTip(reportId: number, raw: string): Promise<{ ok: boolean; error?: string }> {
  const c = checkNote(raw), text = clean(c.note);
  if (c.error && !/字まで/.test(c.error)) return { ok: false, error: c.error };
  if (!text) return { ok: false, error: '商品の名前を書いてください' };
  if ([...text].length > TIP_MAX) return { ok: false, error: `${TIP_MAX}字までです` };
  const cid = await currentClientId(), from = Date.parse(`${todayJST()}T00:00:00+09:00`);
  // 自分が今日「売り切れあり」を押した投稿にだけ付けられる
  const r = cid && await one<{ event_id: number; shop: string }>('SELECT event_id, shop FROM goods_reports WHERE id = $1 AND client_id = $2 AND value = $3 AND item = $4 AND hidden = 0 AND created_at >= $5', [reportId, cid, GOODS_SOLD.value, '', from]);
  if (!r) return { ok: false, error: '送れませんでした。ページを読み直してください' };
  const had = await q<{ text: string }>('SELECT text FROM goods_tips WHERE client_id = $1 AND event_id = $2 AND created_at >= $3', [cid, r.event_id, from]);
  if (had.some((x) => x.text === text)) return { ok: true };
  if (had.length >= PER_DAY) return { ok: false, error: `1日${PER_DAY}つまでです` };
  await q('INSERT INTO goods_tips (event_id, shop, text, client_id, created_at) VALUES ($1, $2, $3, $4, $5)', [r.event_id, r.shop, text, cid, Date.now()]);
  return { ok: true };
}

export type Tip = { id: number; event_id: number; slug: string; name: string; shop: string; text: string; created_at: number };
/** まだ確かめていないもの（2日以内・新しい順） */
export const openTips = () => q<Tip>(`SELECT t.id, t.event_id, e.slug, e.name, t.shop, t.text, t.created_at::float8 AS created_at FROM goods_tips t JOIN events e ON e.id = t.event_id
  WHERE t.done = 0 AND t.created_at >= $1 ORDER BY t.created_at DESC LIMIT 40`, [Date.now() - 2 * 86400_000]);

export const dropTip = (id: number) => q('UPDATE goods_tips SET done = 2 WHERE id = $1', [id]);

/** 商品の一覧にのせ、書いた人の「売り切れ」もその商品の投稿として数える（時刻は書いたとき）。すでに同じ名前があれば投稿だけ足す */
export async function approveTip(id: number, raw: string): Promise<void> {
  const name = clean(raw).slice(0, 48);
  if (!goodsItems(name).length) return;
  const [t] = await q<{ event_id: number; shop: string; client_id: string; created_at: number }>('UPDATE goods_tips SET done = 1 WHERE id = $1 AND done = 0 RETURNING event_id, shop, client_id, created_at::float8 AS created_at', [id]);
  if (!t) return;
  const e = await one<{ goods_items: string }>('SELECT goods_items FROM events WHERE id = $1', [t.event_id]);
  const raw0 = e?.goods_items.trim() ?? '', items = goodsItems(raw0), it = items.find((x) => x.name === name);
  if (!it) {
    if (items.length >= MAX_ITEMS) return;
    const cats = [...raw0.matchAll(/■([^／\n]+)/g)].map((m) => m[1].trim());
    const next = [raw0, cats.length && cats.at(-1) !== TIP_CAT ? `■${TIP_CAT}` : '', name].filter(Boolean).join('／');
    // goods_tip：1＝来場者の投稿だけの一覧、2＝公式の一覧に足したもの
    await q("UPDATE events SET goods_items = $2, goods_pick = 1, goods_tip = CASE WHEN goods_items = '' OR goods_tip = 1 THEN 1 ELSE 2 END WHERE id = $1", [t.event_id, next]);
  }
  const day = Date.parse(`${new Date(t.created_at + 9 * 3600_000).toISOString().slice(0, 10)}T00:00:00+09:00`);
  const size = !it?.sized ? '' : it.opts.length ? null : 'some'; // サイズを選ぶ商品は、どのサイズか分からないので足さない
  if (size === null) return;
  await q(`INSERT INTO goods_reports (event_id, shop, value, item, size, client_id, ip_hash, created_at)
    SELECT $1, $2, $3, $4, $5, $6, '', $7 WHERE NOT EXISTS (SELECT 1 FROM goods_reports WHERE event_id = $1 AND shop = $2 AND item = $4 AND client_id = $6 AND created_at >= $8)`,
    [t.event_id, t.shop, GOODS_SOLD.value, name, size, t.client_id, t.created_at, day]);
}
