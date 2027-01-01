import 'server-only';
import { one, q } from './db';
import { todayJST } from './dates';
import { homeShops, homeWindows, isOn, showDay, showsOf } from './homeward';
import { END_SHOP, END_VALUE, endAt, endOf, inShow, type PastEnd } from './showEnd';
import { homeLabel, isHomeShop } from './homeShop';
import { isStepShop, NOT_YET, okLate, OPEN_SHOP, openFrom, START_MS, START_SHOP, stepLabel } from './liveSteps';
import { hallPage } from './hall';
import { showTimes } from './gateFirst';
import { currentNotices, stopsToday } from './orgNotice';
import { getOrCreateClientId, ipHash, LIMITS, UNDO_MS, waitText } from './posting';
import { currentClientId } from './contrib';
import { GOODS_BAD, GOODS_OPTIONS, peopleFor, peopleAskFor, askFrom, LINE_MORE, LINE_DOWN, upPeople, downPeople, scaleOf, GOODS_SIZES, GOODS_SOLD, GOODS_END, isPickup, isSoccer, PICKUP_NONE, ITEM_OPTIONS, goodsItems, goodsShops, goodsSoldItems, hasGoods, sameAct, type GoodsItem, type GoodsReport, type PastGoods, goodsNow, LAST_LINE_MS, LINE_UP, LINE_SAME, nextPeople } from './goods';
import { isLockerShop, LOCKER_OPTIONS, lockerShop } from './lockers';
import { lockersOf } from './hall';
import { voteBad } from './goodsTips';
import { goodsEndFrom } from './gateFirst';
import { isQueueShop, queueFor, queueKinds, queueOf, QUEUES } from './queues';

const SALT = process.env.IP_HASH_SALT || process.env.ADMIN_SECRET || 'evenow-who';
const row = `id, shop, value, item, size, people, created_at, substr(md5(client_id || $3), 1, 10) AS who`;
const full = (r: Omit<GoodsReport, 'label' | 'level'>): GoodsReport => {
  const o = (r.item ? [...ITEM_OPTIONS, GOODS_BAD] : [...GOODS_OPTIONS, GOODS_SOLD, GOODS_END, ...LOCKER_OPTIONS]).find((x) => x.value === r.value) ?? GOODS_OPTIONS[0];
  return { ...r, created_at: Number(r.created_at), label: (r.shop === END_SHOP && '終わった') || (isStepShop(r.shop) && stepLabel(r)) || homeLabel(r.shop, o.value) || (o.value === 'none' && (queueOf(r.shop)?.none ?? (isPickup(r.shop) ? PICKUP_NONE : ''))) || o.label, level: isStepShop(r.shop) ? 0 : o.level };
};

const dayStart = () => Date.parse(`${todayJST()}T00:00:00+09:00`);
/** 直近90分の列の投稿と、今日の「売り切れが出ている」。それより古くても、場所ごとの最後の1件は6時間まで（「最後の投稿 1時間23分前」に使う）。匿名IDは返さない */
export async function recentGoods(eventId: number): Promise<GoodsReport[]> {
  return (await q<GoodsReport>(`SELECT ${row} FROM goods_reports WHERE event_id = $1 AND hidden = 0 AND (created_at >= $2 OR ((value = 'soldout' OR item <> '' OR shop IN ('q:end', 'q:open', 'q:start')) AND created_at >= $4)
    OR id IN (SELECT DISTINCT ON (shop) id FROM goods_reports WHERE event_id = $1 AND hidden = 0 AND item = '' AND value <> 'soldout' AND shop NOT IN ('q:end', 'q:open', 'q:start') AND created_at >= $5 ORDER BY shop, created_at DESC)) ORDER BY created_at DESC LIMIT 900`,
    [eventId, Date.now() - 90 * 60_000, SALT, dayStart(), Date.now() - LAST_LINE_MS])).map(full);
}

type Res = { ok: true; report?: GoodsReport; removed?: number; /** 「誤った情報」が集まって、この商品の投稿を消した */ gone?: boolean } | { ok: false; error: string };
const event = (id: number) => one<{ name: string; genre_slug: string; venue_name: string; start_date: string; end_date: string; status: string; goods_on: number; goods_shops: string; goods_items: string; prefecture: string; time_text: string; shuttle_info: string; hide_cats: string }>(
  `SELECT e.name, g.slug AS genre_slug, e.venue_name, e.start_date, e.end_date, e.status, e.goods_on, e.goods_shops, e.goods_items, e.prefecture, e.time_text, e.shuttle_info, e.hide_cats
   FROM events e JOIN genres g ON g.id = e.genre_id WHERE e.id = $1 AND e.published = 1`, [id]);
/** いま投稿できないときの理由（中止・開催日でない・主催者が今日は中止／終了） */
const closed = async (eventId: number, e: Parameters<typeof isOn>[0] & { status: string }) => e.status !== 'scheduled' ? 'このイベントは中止・延期のため投稿できません'
  : !isOn(e) ? '投稿は開催日だけ受け付けています'
  : stopsToday(await currentNotices(eventId)) ? '主催者のお知らせ（今日は中止・終了）が出ているため、投稿できません' : '';

/** 列の投稿。決まりはトイレ・駐車場と同じ（同じ売り場は1分に1回・短時間の大量投稿は止める） */
export async function postGoods(eventId: number, shop: string, value: string, trend = '', up?: number): Promise<Res> {
  const e = await event(eventId);
  if (shop === END_SHOP) return { ok: false, error: '投稿できませんでした' }; // 終わった時刻は postEnd だけ
  // コインロッカーの空き（shop は「lk:場所」・会場の公式の案内にある場所だけ）
  const locker = isLockerShop(shop);
  // 入場の列・参拝の列（shop は「q:gate」「q:pray」・そのイベントに出しているほうだけ）
  const home = isHomeShop(shop); // 帰りの混雑（会場の出口・公式のアクセスにある駅だけ）
  const queue = isQueueShop(shop), qk = e && queue ? queueFor(e) : null;
  const opt = (locker ? LOCKER_OPTIONS : queue ? GOODS_OPTIONS : [...GOODS_OPTIONS, GOODS_SOLD, GOODS_END]).find((o) => o.value === value);
  if (!e || !opt || (locker ? !lockersOf(e)?.places.some((p) => lockerShop(p.k) === shop) : home ? !homeShops(e).includes(shop) : queue ? !qk || !queueKinds(qk).some((k) => QUEUES[k].shop === shop) : !hasGoods(e))) return { ok: false, error: '投稿できませんでした' };
  const shops = goodsShops(e.goods_shops);
  if (locker || queue) { /* 場所は上で確かめた */ } else if (shops.length ? !shops.includes(shop) : shop !== '') return { ok: false, error: '売り場の案内が変わりました。ページを読み直してください' };
  const why = await closed(eventId, e);
  if (why) return { ok: false, error: why };
  if (home && !homeWindows(e, Date.now() - 15 * 60_000, true).some(([a]) => a <= Date.now())) return { ok: false, error: '帰りの混雑は、終わるころから投稿できます' };
  if ((isPickup(shop) || isSoccer(e)) && (value === GOODS_SOLD.value || value === GOODS_END.value)) return { ok: false, error: '投稿できませんでした' };
  if (value === GOODS_END.value) { const from = goodsEndFrom(e, todayJST()); if (!from || Date.now() < from) return { ok: false, error: '「販売は終わっていた」は、始まってから押せます' }; }
  const cid = await getOrCreateClientId(), iph = await ipHash(), now = Date.now();
  // 売り切れは1人1日1回（もう押していれば、その投稿を返すだけ）
  if (value === GOODS_SOLD.value) {
    const had = await one<GoodsReport>(`SELECT ${row} FROM goods_reports WHERE client_id = $1 AND event_id = $2 AND shop = $4 AND value = 'soldout' AND item = '' AND hidden = 0 AND created_at >= $5 LIMIT 1`, [cid, eventId, SALT, shop, dayStart()]);
    if (had) return { ok: true, report: full(had) };
  }
  const last = value === GOODS_SOLD.value ? undefined : await one<{ at: number }>("SELECT created_at AS at FROM goods_reports WHERE client_id = $1 AND event_id = $2 AND shop = $3 AND value <> 'soldout' AND item = '' ORDER BY created_at DESC LIMIT 1", [cid, eventId, shop]);
  if (last && now - Number(last.at) < LIMITS.sameSpotIntervalSec * 1000) return { ok: false, error: `同じ場所への投稿は1分あけてください（${waitText(LIMITS.sameSpotIntervalSec - (now - Number(last.at)) / 1000)}）` };
  const n = await one<{ c: number; i: number }>("SELECT COUNT(*) FILTER (WHERE client_id = $1)::int AS c, COUNT(*) FILTER (WHERE ip_hash = $2)::int AS i FROM goods_reports WHERE created_at >= $3 AND item = '' AND (client_id = $1 OR ip_hash = $2)",
    [cid, iph, now - LIMITS.perClientWindowMin * 60_000]);
  if ((n?.c ?? 0) >= LIMITS.perClientMax || (n?.i ?? 0) >= LIMITS.perIpMax) return { ok: false, error: '短時間の投稿が多すぎます。少し待ってから押してください' };
  // 「いまも長い列」「さらに伸びた」：いまの人数を引きつぐ・1つ上げる（いまも「長い列」が出ているときだけ）
  let size = '', people = 0;
  if (value === 'long' && !locker && (trend === LINE_UP || trend === LINE_SAME || trend === LINE_DOWN)) {
    const c = goodsNow(await recentGoods(eventId), shop, now, scaleOf(e));
    if (c?.report.value === 'long') { size = trend; // さらに伸びた：選んだ人数。「分からない」（0）なら、いまの人数のまま。人数を送らない古い画面からは1つ上
      const sc = scaleOf(e), n = c.peopleN;
      // 少し減った：選んだ人数。「分からない」なら人数なし（前の人数は、もう合わないため）
      if (trend === LINE_DOWN) people = downPeople(shop, sc, n).some((p) => p.value === up) ? up! : 0;
      else people = trend === LINE_SAME || up === 0 ? n : up !== undefined && upPeople(shop, sc, n).some((p) => p.value === up) ? up : nextPeople(shop, sc, n); }
  }
  const r = await one<GoodsReport>(`INSERT INTO goods_reports (event_id, shop, value, client_id, ip_hash, created_at, size, people) VALUES ($1, $2, $4, $5, $6, $7, $8, $9) RETURNING ${row}`, [eventId, shop, SALT, value, cid, iph, now, size, people]);
  return { ok: true, report: full(r!) };
}

/** 終わった時刻（ago＝何分前）：帰りの時間帯だけ。1人1公演に1つ（押し直すと書きかえ） */
export async function postEnd(eventId: number, ago: number): Promise<Res> {
  const e = await event(eventId), now = Date.now(), at = now - ago * 60_000;
  const s = e && showsOf(e, showDay(e)).find((x) => inShow(x, at));
  if (!e || !Number.isInteger(ago) || ago < 0 || ago > 240) return { ok: false, error: '投稿できませんでした' };
  const why = await closed(eventId, e);
  if (why) return { ok: false, error: why };
  if (!s || !homeWindows(e, now - 15 * 60_000).some(([a]) => a <= now)) return { ok: false, error: '終わった時刻は、終わるころから投稿できます' };
  const cid = await getOrCreateClientId(), iph = await ipHash();
  const had = (await q<{ id: number; created_at: number; people: number; hidden: number }>('SELECT id, created_at, people, hidden FROM goods_reports WHERE client_id = $1 AND event_id = $2 AND shop = $3 AND created_at >= $4', [cid, eventId, END_SHOP, s.start])).find((r) => inShow(s, endAt({ created_at: Number(r.created_at), people: r.people })));
  if (had?.hidden) return { ok: false, error: '投稿できませんでした' }; // 運営が消したもの
  if (had) return { ok: true, report: full((await one<GoodsReport>(`UPDATE goods_reports SET created_at = $1, people = $2 WHERE id = $4 RETURNING ${row}`, [now, ago, SALT, had.id]))!) };
  const n = await one<{ i: number }>('SELECT COUNT(*)::int AS i FROM goods_reports WHERE created_at >= $1 AND shop = $2 AND ip_hash = $3', [now - LIMITS.perClientWindowMin * 60_000, END_SHOP, iph]);
  if ((n?.i ?? 0) >= LIMITS.perIpMax) return { ok: false, error: '短時間の投稿が多すぎます。少し待ってから押してください' };
  return { ok: true, report: full((await one<GoodsReport>(`INSERT INTO goods_reports (event_id, shop, value, client_id, ip_hash, created_at, people) VALUES ($1, $2, $4, $5, $6, $7, $8) RETURNING ${row}`, [eventId, END_SHOP, SALT, END_VALUE, cid, iph, now, ago]))!) };
}
/** 入場が始まった・開演の遅れ（lib/liveSteps.ts・ライブと試合のページだけ）。1人1公演に1つ（押し直すと書きかえ） */
export async function postStep(eventId: number, step: string, n: number): Promise<Res> {
  const e = await event(eventId), now = Date.now(), bad: Res = { ok: false, error: '投稿できませんでした' };
  if (!e || !hallPage(e)) return bad;
  const why = await closed(eventId, e);
  if (why) return { ok: false, error: why };
  const day = showDay(e), shows = showsOf(e, day), opens = showTimes(e.time_text, day).open.map((m) => Date.parse(`${day}T00:00:00+09:00`) + m * 60_000);
  let shop = '', from = 0;
  if (step === 'open') {
    const s = shows.find((x) => x.start > now), o = s && opens.filter((x) => x < s.start && x > (shows[shows.indexOf(s) - 1]?.start ?? 0)).pop();
    if (n !== 0 || queueFor(e) !== 'gate') return bad;
    if (!s || now < openFrom(s.start, o ?? 0)) return { ok: false, error: '「入場が始まった」は、開場のころから始まりまで押せます' };
    shop = OPEN_SHOP; from = openFrom(s.start, o ?? 0);
  } else if (step === 'start') {
    const s = shows.filter((x) => x.start <= now).pop();
    if (!okLate(n) && n !== NOT_YET) return bad;
    if (!s || now > Math.min(s.start + START_MS, s.next) || (n !== NOT_YET && now < s.start + (n - 4) * 60_000)) return { ok: false, error: '始まりの様子は、開演の時刻から押せます' };
    shop = START_SHOP; from = s.start - 300_000;
  } else return bad;
  const cid = await getOrCreateClientId(), iph = await ipHash();
  const had = await one<{ id: number; hidden: number }>('SELECT id, hidden FROM goods_reports WHERE client_id = $1 AND event_id = $2 AND shop = $3 AND created_at >= $4 ORDER BY created_at DESC LIMIT 1', [cid, eventId, shop, from]);
  if (had?.hidden) return bad; // 運営が消したもの
  // 「入場が始まった」は最初に押した時刻が大事なので、押し直しても時刻は変えない
  if (had) return { ok: true, report: full((await one<GoodsReport>(`UPDATE goods_reports SET created_at = CASE WHEN shop = 'q:open' THEN created_at ELSE $1 END, people = $2 WHERE id = $4 RETURNING ${row}`, [now, n, SALT, had.id]))!) };
  const c = await one<{ i: number }>('SELECT COUNT(*)::int AS i FROM goods_reports WHERE created_at >= $1 AND shop = $2 AND ip_hash = $3', [now - LIMITS.perClientWindowMin * 60_000, shop, iph]);
  if ((c?.i ?? 0) >= LIMITS.perIpMax) return { ok: false, error: '短時間の投稿が多すぎます。少し待ってから押してください' };
  return { ok: true, report: full((await one<GoodsReport>(`INSERT INTO goods_reports (event_id, shop, value, client_id, ip_hash, created_at, people) VALUES ($1, $2, $4, $5, $6, $7, $8) RETURNING ${row}`, [eventId, shop, SALT, step, cid, iph, now, n]))!) };
}
/** 前の日・別の会場・去年の、同じ出演者（同じ催し）の終わった時刻。day より前のいちばん新しい日 */
export async function pastEnds(e: { id: number; name: string }, day: string): Promise<PastEnd | null> {
  const to = Date.parse(`${day}T00:00:00+09:00`);
  const evs = (await q<{ id: number; name: string; venue_name: string; prefecture: string; genre_slug: string; time_text: string; start_date: string; end_date: string }>(`SELECT e.id, e.name, e.venue_name, e.prefecture, g.slug AS genre_slug, e.time_text, e.start_date, e.end_date FROM events e JOIN genres g ON g.id = e.genre_id
    WHERE e.is_sample = 0 AND e.published = 1 AND e.id IN (SELECT event_id FROM goods_reports WHERE shop = $1 AND hidden = 0 AND created_at < $2)`, [END_SHOP, to + 12 * 3600_000])).filter((x) => x.id === e.id || sameAct(x.name, e.name));
  let best: PastEnd | null = null;
  for (const ev of evs) {
    const reps = (await q<GoodsReport>(`SELECT ${row} FROM goods_reports WHERE event_id = $1 AND shop = $2 AND hidden = 0 ORDER BY created_at DESC LIMIT 400`, [ev.id, END_SHOP, SALT])).map(full);
    // 投稿のあった日（0時をすぎた投稿は前の日の公演のこともある）を新しい順に
    const days = [...new Set(reps.flatMap((r) => [jstDay(endAt(r)), jstDay(endAt(r) - 12 * 3600_000)]))].filter((d) => d < day && (!best || d > best.date)).sort().reverse();
    for (const d of days) {
      const shows = showsOf(ev, d).flatMap((s) => { const x = endOf(reps, s); return x ? [{ end: x.at, mins: (x.at - s.start) / 60_000, n: x.n }] : []; });
      if (shows.length) { best = { date: d, venue: ev.venue_name, same: ev.id === e.id, shows }; break; }
    }
  }
  return best;
}

/** サイズの選び方：名前の分かる商品は「S,M」か「all」・分からない商品は some／all・サイズの無い商品は空 */
const sizeOk = (it: GoodsItem, size: string) => it.opts.length ? size === 'all' || (size !== '' && size.split(',').every((o, i, l) => it.opts.includes(o) && l.indexOf(o) === i))
  : it.sized ? GOODS_SIZES.some((z) => z.value === size) : size === '';

const jstDay = (t: number) => new Date(t + 9 * 3600_000).toISOString().slice(0, 10), jstHm = (t: number) => new Date(t + 9 * 3600_000).toISOString().slice(11, 16).replace(/^0/, '');
/**
 * 前回の売り切れ（運営者の依頼 2026-12-28）：同じ出演者・同じ催しの、今日より前のいちばん新しい日。投稿は消さずに残してあるので、来年・別会場・ツアーでも出せる。
 * 実際の投稿だけ。1人だけの商品は「かも」。時刻は最初の投稿の時刻
 */
export async function pastGoods(e: { id: number; name: string; start_date: string }): Promise<PastGoods | null> {
  const today = dayStart();
  const evs = (await q<{ id: number; name: string; venue_name: string; goods_items: string }>("SELECT id, name, venue_name, goods_items FROM events WHERE published = 1 AND is_sample = 0 AND id IN (SELECT event_id FROM goods_reports WHERE item <> '' AND value = 'soldout' AND hidden = 0 AND created_at < $1)", [today])).filter((x) => x.id === e.id || sameAct(x.name, e.name));
  if (!evs.length) return null;
  const last = await one<{ event_id: number; at: number }>("SELECT event_id, created_at AS at FROM goods_reports WHERE event_id = ANY(string_to_array($1, ',')::int[]) AND item <> '' AND value = 'soldout' AND hidden = 0 AND created_at < $2 ORDER BY created_at DESC LIMIT 1", [evs.map((x) => x.id).join(','), today]);
  if (!last) return null;
  const ev = evs.find((x) => x.id === last.event_id)!, date = jstDay(Number(last.at)), from = Date.parse(`${date}T00:00:00+09:00`);
  const reps = (await q<GoodsReport>(`SELECT ${row} FROM goods_reports WHERE event_id = $1 AND hidden = 0 AND created_at >= $2 AND created_at < $4 AND (value = 'long' OR (item <> '' AND value = 'soldout')) AND shop NOT LIKE 'q:%' ORDER BY created_at`, [ev.id, from, SALT, from + 86400_000])).map(full);
  const items = goodsSoldItems(reps, null, goodsItems(ev.goods_items)).map((x) => ({ item: x.item, label: x.label, n: x.n, t: Math.min(...reps.filter((r) => r.item === x.item).map((r) => r.created_at)) }))
    .sort((a, b) => a.t - b.t).map(({ t, ...x }) => ({ ...x, at: jstHm(t) }));
  // 「長い列」が2人以上から出ていた時間帯（いちばん多かった1時間）
  const hours = new Map<string, Set<string>>();
  for (const r of reps) if (r.value === 'long') { const h = jstHm(r.created_at).split(':')[0]; hours.set(h, (hours.get(h) ?? new Set()).add(r.who)); }
  const top = [...hours].sort((a, b) => b[1].size - a[1].size)[0];
  return items.length ? { date, venue: ev.venue_name, same: ev.id === e.id, items, long: top && top[1].size > 1 ? `${top[0]}時台` : '' } : null;
}

/** 商品ごとの売り切れ・誤った情報。公式の商品名だけ・1人1日1つの答え（押し直すと書きかえ・value が空なら取り消し） */
export async function postGoodsItem(eventId: number, shop: string, item: string, value: string, size: string): Promise<Res> {
  const r = await saveItem(eventId, shop, item, value, size);
  return r.ok && value === GOODS_BAD.value && await voteBad(eventId, shop, item) ? { ...r, gone: true } : r;
}
async function saveItem(eventId: number, shop: string, item: string, value: string, size: string): Promise<Res> {
  const e = await event(eventId), it = e && goodsItems(e.goods_items).find((x) => x.name === item), shops = goodsShops(e?.goods_shops);
  if (!e || !it || !hasGoods(e) || isSoccer(e) || (shops.length ? !shops.includes(shop) : shop !== '')) return { ok: false, error: '商品の一覧が変わりました。ページを読み直してください' };
  if (value && (![GOODS_SOLD, GOODS_BAD].some((o) => o.value === value) || (value === GOODS_SOLD.value ? !sizeOk(it, size) : size !== ''))) return { ok: false, error: '投稿できませんでした' };
  const why = await closed(eventId, e);
  if (why) return { ok: false, error: why };
  const cid = await getOrCreateClientId(), iph = await ipHash(), now = Date.now();
  const had = await one<GoodsReport & { off: number }>(`SELECT ${row}, hidden AS off FROM goods_reports WHERE client_id = $1 AND event_id = $2 AND shop = $4 AND item = $5 AND created_at >= $6 AND hidden <> 2 ORDER BY id DESC LIMIT 1`, [cid, eventId, SALT, shop, item, dayStart()]);
  if (had?.off) return { ok: false, error: '投稿できませんでした' }; // 運営が消したもの
  if (!value) {
    if (had) await q('DELETE FROM goods_reports WHERE id = $1', [had.id]);
    return { ok: true, removed: had?.id };
  }
  if (had) {
    // 売り切れのサイズを足しただけなら、時刻は最初に見つけたときのまま（「○時ごろ売り切れ」に使う）
    const r = await one<GoodsReport>(`UPDATE goods_reports SET value = $1, size = $2, created_at = $4 WHERE id = $5 RETURNING ${row}`, [value, size, SALT, had.value === value && value === GOODS_SOLD.value ? Number(had.created_at) : now, had.id]);
    return { ok: true, report: full(r!) };
  }
  const n = await one<{ c: number; i: number }>("SELECT COUNT(*) FILTER (WHERE client_id = $1)::int AS c, COUNT(*) FILTER (WHERE ip_hash = $2)::int AS i FROM goods_reports WHERE created_at >= $3 AND item <> '' AND (client_id = $1 OR ip_hash = $2)", [cid, iph, now - LIMITS.perClientWindowMin * 60_000]);
  if ((n?.c ?? 0) >= LIMITS.perClientMax * 3 || (n?.i ?? 0) >= LIMITS.perIpMax * 5) return { ok: false, error: '短時間の投稿が多すぎます。少し待ってから押してください' };
  const r = await one<GoodsReport>(`INSERT INTO goods_reports (event_id, shop, value, item, size, client_id, ip_hash, created_at) VALUES ($1, $2, $4, $5, $6, $7, $8, $9) RETURNING ${row}`, [eventId, shop, SALT, value, item, size, cid, iph, now]);
  return { ok: true, report: full(r!) };
}

/** 自分の、今日のその商品の投稿（名前を書いて足したあと、画面にすぐ出すため） */
export async function myItem(eventId: number, shop: string, item: string, cid: string): Promise<GoodsReport | undefined> {
  const r = await one<GoodsReport>(`SELECT ${row} FROM goods_reports WHERE client_id = $1 AND event_id = $2 AND shop = $4 AND item = $5 AND created_at >= $6 AND hidden = 0 ORDER BY id DESC LIMIT 1`, [cid, eventId, SALT, shop, item, dayStart()]);
  return r && full(r);
}

/** お礼の画面の「取り消す」：自分のブラウザの投稿だけ（lib/posting.ts の undoReport と同じ決まり） */
export async function undoGoods(id: number): Promise<number | null> {
  const cid = await currentClientId();
  if (!cid || !Number.isInteger(id)) return null;
  return (await one<{ event_id: number }>('DELETE FROM goods_reports WHERE id = $1 AND client_id = $2 AND hidden = 0 AND created_at >= $3 RETURNING event_id', [id, cid, Date.now() - UNDO_MS]))?.event_id ?? null;
}

/** 「長い列」の人数（任意）：いま投稿した本人だけ・10分以内 */
export async function setGoodsPeople(id: number, people: number): Promise<{ ok: boolean; event_id?: number; size?: string }> {
  const cid = await currentClientId();
  if (!cid) return { ok: false };
  const w = await one<{ event_id: number; shop: string; size: string; name: string; venue_name: string | null }>('SELECT g.event_id, g.shop, g.size, e.name, e.venue_name FROM goods_reports g JOIN events e ON e.id = g.event_id WHERE g.id = $1 AND g.client_id = $2', [id, cid]);
  if (!w) return { ok: false };
  // もっと上の人数は、いまの列（この投稿を除く）がふだんのいちばん上に届いているときだけ
  const scale = scaleOf(w), base = peopleFor(w.shop, scale), cur = askFrom(await recentGoods(w.event_id), { id, size: w.size }, w.shop, Date.now(), scale);
  if (![...base, ...peopleAskFor(w.shop, scale, cur)].some((p) => p.value === people)) return { ok: false };
  const more = people > base[base.length - 1].value && people > cur;
  const r = await one<{ event_id: number; size: string }>("UPDATE goods_reports SET people = $1, size = CASE WHEN size IN ('up', 'down') THEN size WHEN $5::int = 1 THEN $6 WHEN size = $6 THEN '' ELSE size END WHERE id = $2 AND client_id = $3 AND value = 'long' AND created_at >= $4 RETURNING event_id, size", [people, id, cid, Date.now() - 600_000, more ? 1 : 0, LINE_MORE]);
  return r ? { ok: true, event_id: r.event_id, size: r.size } : { ok: false };
}

/** 参拝の列の、時間帯ごとの実際の投稿（今日の1時間以上前の分と、前の日まで・新しい2日分）。同じ時間に意見が割れたら、その時間は出さない */
export type PrayDay = { day: string; label: string; hours: { hour: number; label: string; level: number; n: number }[] };
export async function prayHours(eventId: number, now = Date.now()): Promise<PrayDay[]> {
  const rows = (await q<GoodsReport>(`SELECT ${row} FROM goods_reports WHERE event_id = $1 AND shop = 'q:pray' AND item = '' AND hidden = 0 AND created_at >= $2 AND created_at < $4 ORDER BY created_at DESC LIMIT 3000`,
    [eventId, now - 5 * 86400_000, SALT, now - 3600_000])).map(full);
  const today = todayJST(), by = new Map<string, Map<number, GoodsReport[]>>();
  for (const r of rows) {
    const day = jstDay(r.created_at), h = Number(jstHm(r.created_at).split(':')[0]), m = by.get(day) ?? new Map<number, GoodsReport[]>();
    m.set(h, [...(m.get(h) ?? []), r]); by.set(day, m);
  }
  return [...by].map(([day, m]) => ({
    day, label: day === today ? 'きょう' : `${Number(day.slice(5, 7))}/${Number(day.slice(8))}`,
    hours: [...m].sort((a, b) => a[0] - b[0]).flatMap(([hour, rs]) => {
      const last = rs.filter((r, i) => rs.findIndex((x) => x.who === r.who) === i); // 1人1票（いちばん新しいもの）
      const votes = [...Map.groupBy(last, (r) => r.value).values()].sort((a, b) => b.length - a.length);
      return votes[1]?.length === votes[0].length ? [] : [{ hour, label: votes[0][0].label, level: votes[0][0].level, n: votes[0].length }];
    }),
  })).filter((d) => d.hours.length).slice(0, 2);
}
