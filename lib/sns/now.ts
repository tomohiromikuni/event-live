import 'server-only';
import { consensus } from '../consensus';
import { q } from '../db';
import { clockTime, FRESH_MIN } from '../freshness';
import { goodsNow, scaleOf, type GoodsReport } from '../goods';
import { floorOf } from '../hall';
import { isLockerShop, lockerName } from '../lockers';
import { soldText } from '../share';
import { withSex } from '../toiletSex';

/**
 * 来場者の投稿から「いま、グッズが長い列になっているようです。」を作る（運営者の依頼 2027-01-02・v33.8）。
 * X の文（lib/sns/compose.ts）と、リンクのサムネ（app/og/[slug] の n＝その時刻）で同じものを使う。実際の投稿だけ・意見が割れている地点は使わない。
 */
type Ev = { id: number; name: string; prefecture: string; venue_name: string | null; genre_slug: string };
export type Rep = { spot_id: number; spot_name: string; value: string; label: string; level: number; created_at: number; client_id: string; sex: string; shop: string; people: number; size: string; item: string };

/** グッズ売り場の列の投稿も、現地の投稿として並べる（地点の番号は重ならないようにマイナス） */
const GOODS_REPS = `UNION ALL SELECT -1 - ABS(hashtext(shop) % 1000000) - CASE WHEN value = 'soldout' THEN 2000000 ELSE 0 END AS spot_id, CASE WHEN shop LIKE 'lk:%' THEN shop WHEN shop = 'q:gate' THEN '入場の列' WHEN shop = 'q:pray' THEN '参拝の列' WHEN shop = 'q:amulet' THEN 'お守りの列' WHEN shop = 'q:stall' THEN '屋台の混雑' WHEN shop = 'q:out' THEN '会場の出口' WHEN shop LIKE 'q:out:%' THEN '会場の出口（' || substr(shop, 7) || '）' WHEN shop LIKE 'q:st:%' THEN '帰りの' || substr(shop, 6) ELSE CASE WHEN shop ~ '受け?取' THEN 'グッズ' ELSE 'グッズ売り場' END || CASE WHEN shop = '' THEN '' ELSE '（' || shop || '）' END END, value,
  CASE WHEN shop LIKE 'q:out%' THEN CASE value WHEN 'none' THEN 'すぐ出られる' WHEN 'some' THEN '少し待つ' ELSE 'かなり待つ' END WHEN shop LIKE 'q:st:%' OR shop = 'q:stall' THEN CASE value WHEN 'none' THEN '空いている' WHEN 'some' THEN '混んでいる' ELSE 'かなり混雑' END ELSE CASE value WHEN 'none' THEN CASE shop WHEN 'q:gate' THEN 'すぐ入れる' WHEN 'q:pray' THEN 'すぐ参拝できる' WHEN 'q:amulet' THEN 'すぐ買える' ELSE CASE WHEN shop ~ '受け?取' THEN 'すぐ受け取れる' ELSE '並ばず買える' END END WHEN 'some' THEN '少し並ぶ' WHEN 'long' THEN '長い列' WHEN 'soldout' THEN '売り切れが出ています' WHEN 'ended' THEN '販売は終わっていた' WHEN 'lk_free' THEN '空きあり' WHEN 'lk_few' THEN '残りわずか' WHEN 'lk_full' THEN '空きなし' ELSE '販売していない' END END,
  CASE value WHEN 'none' THEN 0 WHEN 'some' THEN 1 WHEN 'long' THEN 3 WHEN 'lk_free' THEN 0 WHEN 'lk_few' THEN 1 WHEN 'lk_full' THEN 3 ELSE 4 END, created_at, client_id, '' AS sex, shop, people, size, item FROM goods_reports WHERE event_id = $1 AND hidden = 0 AND shop NOT IN ('q:end', 'q:open', 'q:start') AND (item = '' OR value = 'soldout') AND ip_hash <> 'seed' AND created_at >= $2 AND created_at <= $3`;
/** since 〜 until の投稿（新しい順） */
export const repsOf = (eventId: number, since: number, until = Date.now()) => q<Rep>(`SELECT r.spot_id, s.name AS spot_name, r.value, r.label, r.level, r.created_at, r.client_id, r.sex, '' AS shop, 0 AS people, '' AS size, '' AS item FROM reports r JOIN spots s ON s.id = r.spot_id
  WHERE s.source <> 'venue_off' AND r.event_id = $1 AND r.hidden = 0 AND r.ip_hash <> 'seed' AND r.created_at >= $2 AND r.created_at <= $3 ${GOODS_REPS} ORDER BY created_at DESC`, [eventId, since, until]);

export type NowItem = Rep & { /** 30分以内 */ fresh: boolean; /** 「長い列」の人数（あれば） */ many: string; /** 売り切れの商品名（教えてくれた人が多い順。一部のサイズ・種類だけなら「（一部）」） */ sold: string[] };
export type Now = { items: NowItem[]; /** 長い列・満車・売り切れなど、早く知らせたいもの（30分以内） */ busy: boolean; content: string; newest: number; count: number; users: number };

const soldNames = (list: Rep[]) => {
  const m = new Map<string, { who: Set<string>; all: boolean }>();
  for (const r of list) if (r.item) { const x = m.get(r.item) ?? m.set(r.item, { who: new Set(), all: false }).get(r.item)!; x.who.add(r.client_id); if (!r.size || r.size === 'all') x.all = true; }
  return [...m].sort((a, b) => b[1].who.size - a[1].who.size).map(([n, x]) => (x.all ? n : `${n}（一部）`));
};
/** 地点ごとに1つ（トイレは女性用と男性用を分ける）。30分以内は多数決（割れたら出さない）、それより古いものは最後の1件。先頭＝見出しにするもの */
export function nowOf(reps: Rep[], e: Ev, now: number): Now | null {
  const m = new Map<string, Rep[]>();
  for (const x of reps) {
    const r = { ...x, created_at: Number(x.created_at), people: Number(x.people) }, k = `${r.spot_id}${r.sex}`;
    const name = isLockerShop(r.spot_name) ? `コインロッカー ${lockerName(floorOf(e)?.key, r.spot_name)}`.trim() : withSex(r.spot_name.replace(/（会場から[^）]*）/, ''), r.sex);
    (m.get(k) ?? m.set(k, []).get(k)!).push({ ...r, spot_name: name });
  }
  const items: NowItem[] = [];
  for (const list of m.values()) {
    let r = list[0];
    const fresh = now - r.created_at < FRESH_MIN * 60_000;
    if (fresh) {
      const c = consensus(list.map((x) => ({ ...x, who: x.client_id })), now);
      if (!c || c.stale || c.split) continue;
      r = c.report;
    } else if (new Set(list.filter((x) => x.created_at >= r.created_at - FRESH_MIN * 60_000).map((x) => x.label)).size > 1) continue;
    const many = r.spot_id < 0 && r.value === 'long' ? goodsNow(list.map((x) => ({ ...x, id: 0, who: x.client_id }) as GoodsReport), r.shop, now, scaleOf(e))?.people ?? '' : '';
    items.push({ ...r, fresh, many, sold: r.value === 'soldout' ? soldNames(list) : [] });
  }
  if (!items.length) return null;
  const score = (r: NowItem) => (r.fresh ? 10 : 0) + (isLockerShop(r.shop) ? (r.level === 3 ? 1 : 0) : r.level === 3 ? 4 : r.value === 'soldout' ? 3 : 0);
  items.sort((a, b) => score(b) - score(a) || b.created_at - a.created_at);
  return { items, busy: score(items[0]) >= 13, newest: Math.max(...items.map((r) => r.created_at)), count: reps.length, users: new Set(reps.map((r) => r.client_id)).size,
    content: items.map((r) => `${r.spot_id}${r.sex}:${r.label}${r.many}${r.sold.join()}`).join('|') };
}

/** 「入場の列」→「入場」（文の主語） */
const subject = (r: Rep) => r.spot_name.replace(/^グッズ売り場/, 'グッズ').replace(/^(入場|参拝|お守り)の列$/, '$1').replace(/^屋台の混雑$/, '屋台');
/** いま、○○が長い列になっているようです。（30分をすぎたものは「15:20ごろ、…なっていたようです。」） */
export function nowSentence(r: NowItem): string {
  if (r.value === 'soldout') return `🏷️ ${soldText(r.sold)}`;
  const s = subject(r), p = !r.fresh;
  const w = /^長い列/.test(r.label) ? `${s}が長い列になって${p ? 'いた' : 'いる'}`
    : r.label === 'かなり混雑' ? `${s}がかなり混雑して${p ? 'いた' : 'いる'}` : `${s}は「${r.label}」${p ? 'だった' : 'の'}`;
  return `${p ? `${clockTime(r.created_at)}ごろ` : 'いま'}、${w}ようです。`;
}
/** 見出しのほかの行 */
export const nowLine = (r: NowItem) => (r.value === 'soldout' ? `🏷️ ${soldText(r.sold)}（${clockTime(r.created_at)}）` : `・${r.spot_name}：${r.label}（${clockTime(r.created_at)}）`);
/** サムネの帯：グッズが長い列！500人以上 */
export function nowShort(r: NowItem): string {
  const s = subject(r).replace(/^(.{16}).+(（[女男]性用）)$/, '$1$2');
  return r.value === 'soldout' ? soldText(r.sold, 18) : /^長い列/.test(r.label) ? `${s}が長い列！${r.many}` : r.label === 'かなり混雑' ? `${s}がかなり混雑！` : `${s}：${r.label}`;
}

/** サムネ用：リンクに付いた時刻（lib/share.ts の nowTok）のときの見出し。その時刻に合う投稿が無い・消されたときは null */
export async function nowAt(e: Ev, tok: string | null): Promise<NowItem | null> {
  const t = tok && /^[0-9a-z]{5,7}$/.test(tok) ? parseInt(tok, 36) * 60_000 : 0;
  if (!t || t > Date.now() + 120_000 || t < Date.now() - 3 * 86400_000) return null;
  return nowOf(await repsOf(e.id, t - 2 * 3600_000, t), e, t)?.items[0] ?? null;
}
