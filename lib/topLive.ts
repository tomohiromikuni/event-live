import 'server-only';
import { q } from './db';
import { addDays, todayJST } from './dates';
import { noShow, showTimes } from './gateFirst';
import { hallPage } from './hall';
import { homeShops, homeWindows, isOn, isOver, restDay, showDay } from './homeward';
import { BUS_SHOP, homeOf } from './homeShop';
import { recentGoods } from './goodsStore';
import { goodsItems, goodsName, goodsNow, goodsShops, goodsSold, goodsSoldItems, hasGoods, isPickup, isSoccer, lastLine, scaleOf, type GoodsReport } from './goods';
import { QUEUES, queueFor } from './queues';
import { currentNotices, stopsToday } from './orgNotice';
import { levelColor, relTime } from './freshness';
import { cutVenue, liveTags } from './liveTags';
import { HIDE_SAMPLES } from './queries';
import type { EventCard } from './types';

/**
 * トップページの「今日のライブ」「もうすぐのライブ」「会場から探す」（運営者の判断・見本で決定 2027-01-01・v28.7）。
 * 大きな会場のライブ・公演だけ（試合・祭り・展示場の催しは「ライブ以外のイベント」へ）。列の様子は来場者の投稿だけで、推測は書かない。
 */
export const isLive = (e: EventCard) => e.genre_slug !== 'sports' && hallPage(e);

/** これから30日のライブ・公演（年越しで0時をすぎて続くものも） */
export async function topLives(): Promise<EventCard[]> {
  const t = todayJST();
  const rows = await q<EventCard>(`SELECT e.*, g.name AS genre_name, g.icon AS genre_icon, g.slug AS genre_slug, g.color AS genre_color FROM events e JOIN genres g ON g.id = e.genre_id
    WHERE e.published = 1${HIDE_SAMPLES ? ' AND e.is_sample = 0' : ''} AND e.status = 'scheduled' AND e.end_date >= $1 AND e.start_date <= $2 ORDER BY e.start_date, e.id LIMIT 600`, [addDays(t, -1), addDays(t, 30)]);
  return rows.filter((e) => isLive(e) && !isOver(e));
}

/** 出演者の名前だけ（会場は別の行に出す）。同じ会場の別の公演と見分けがつかなくならないよう、短くなりすぎたら元の名前 */
export const actName = (e: EventCard) => { const n = cutVenue(goodsName(e)); return n.length >= 2 ? n : e.name; };
export const hallName = (e: EventCard) => (e.venue_name ?? '').replace(/（[^）]*）|\([^)]*\)/g, '').replace(/^大和ハウス /, '').trim();

const hm = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
export type Row = { icon: string; title: string; label: string; ago: string; color: string; hot: boolean; old: boolean };
export type LiveCard = { e: EventCard; name: string; venue: string; time: string; start: number; home: boolean; rows: Row[] };

function rowsOf(e: EventCard, all: GoodsReport[], home: boolean, now: number): Row[] {
  const scale = scaleOf(e), out: Row[] = [];
  /** 同じ種類の列（売り場・駅）が複数あれば、いちばん混んでいるもの。いまの投稿が無ければ、最後の投稿を薄く */
  const line = (shops: string[], icon: string, title: (shop: string) => string) => {
    const c = shops.map((s) => ({ s, c: goodsNow(all, s, now, scale) })).filter((x) => x.c).sort((a, b) => Number(a.c!.stale) - Number(b.c!.stale) || b.c!.report.level - a.c!.report.level)[0];
    if (c) { const r = c.c!.report; out.push({ icon, title: title(c.s), label: r.label, ago: relTime(r.created_at, now), color: levelColor(r.level), hot: !c.c!.stale && r.value === 'long', old: c.c!.stale }); return; }
    const l = shops.map((s) => lastLine(all, s, now)).filter((x): x is GoodsReport => !!x).sort((a, b) => b.created_at - a.created_at)[0];
    if (l) out.push({ icon, title: title(l.shop), label: l.label, ago: relTime(l.created_at, now), color: '', hot: false, old: true });
  };
  if (home) {
    const st = homeShops(e), name = (s: string) => (homeOf(s)?.title ?? '帰り').replace(/^帰りの/, '');
    line(st.filter((s) => s.startsWith('q:st:') && s !== BUS_SHOP), 'station', name); line(st.filter((s) => s === BUS_SHOP), 'bus', name);
    line(st.filter((s) => !s.startsWith('q:st:')), 'exit', name);
    if (out.length) return out;
  }
  if (hasGoods(e)) {
    const named = goodsShops(e.goods_shops), shops = named.length ? named : [''];
    line(shops, 'goods', (s) => (isPickup(s) ? 'グッズ受け取りの列' : 'グッズの列'));
    if (!isSoccer(e)) {
      const sold = goodsSoldItems(all, null, goodsItems(e.goods_items)), any = shops.map((s) => goodsSold(all, s)).filter((x) => x);
      const at = sold.length ? Math.max(...sold.map((x) => x.at)) : Math.max(0, ...any.map((x) => x!.at));
      if (at) out.push({ icon: 'soldout', title: sold.length && sold.every((x) => x.label.endsWith('かも')) ? '売り切れかも' : '売り切れ', label: sold.length ? `${sold[0].item}${sold.length > 1 ? ` ほか${sold.length - 1}点` : ''}` : '報告あり', ago: relTime(at, now), color: '#fff', hot: false, old: false });
    }
  }
  if (queueFor(e) === 'gate') line([QUEUES.gate.shop], QUEUES.gate.icon, () => QUEUES.gate.title);
  return out;
}

/** 今日のライブ：始まりの早い順。終わって帰りの時間帯もすぎたもの・休演日・主催者が今日は中止／終了と出したものは外す */
export async function todayLives(list: EventCard[], now = Date.now()): Promise<LiveCard[]> {
  const t = todayJST(now);
  const on = list.filter((e) => isOn(e) && !restDay(e)).filter((e) => {
    const s = showTimes(e.time_text ?? '', showDay(e)); // 時刻の分かる公演は、帰りの時間帯が終わったら外す
    return !(s.start.length || s.end.length) || showDay(e) !== t || homeWindows(e, now).some(([, b]) => b > now);
  });
  const cards = await Promise.all(on.map(async (e): Promise<LiveCard | null> => {
    const [all, notices] = await Promise.all([recentGoods(e.id).catch(() => [] as GoodsReport[]), currentNotices(e.id).catch(() => [])]);
    if (stopsToday(notices)) return null;
    const { open, start } = showTimes(e.time_text ?? '', showDay(e)), home = homeWindows(e, now).some(([a, b]) => now >= a && now < b);
    const time = start.length ? `${open.length === 1 && start.length === 1 ? `${hm(open[0])}開場・` : ''}${start.map(hm).join('／')}開演` : open.length ? `${hm(open[0])}開場` : '開演時間は未確認';
    return { e, name: actName(e), venue: hallName(e), time, start: start[0] ?? open[0] ?? 9999, home, rows: rowsOf(e, all, home, now) };
  }));
  // 投稿のあるものを先に（見に来る人のいる順）、そのなかは始まりの早い順
  return cards.filter((c): c is LiveCard => !!c).sort((a, b) => Number(!a.rows.length) - Number(!b.rows.length) || a.start - b.start || a.e.id - b.e.id);
}

/** もうすぐのライブ：あしたから30日。期間の途中のものは次の公演の日で出す */
export function soonLives(list: EventCard[], today = todayJST()): { day: string; items: EventCard[] }[] {
  const by = new Map<string, EventCard[]>(), last = addDays(today, 30);
  for (const e of list) {
    let d = e.start_date > today ? e.start_date : addDays(today, 1);
    while (d <= e.end_date && noShow(e, d)) d = addDays(d, 1);
    if (d <= e.end_date && d <= last) by.set(d, [...(by.get(d) ?? []), e]);
  }
  return [...by].sort(([a], [b]) => a.localeCompare(b)).map(([day, items]) => ({ day, items }));
}

const MAIN = ['東京ドーム', '日本武道館', '京セラドーム', '横浜アリーナ', '有明アリーナ', 'Kアリーナ', '大阪城ホール', 'バンテリンドーム', 'PayPayドーム', 'ベルーナドーム', 'ぴあアリーナ', 'GMOアリーナ'];
/** これからライブのある会場（よく使われる会場を先に・あとは公演の多い順） */
export function liveVenues(list: EventCard[]): string[] {
  const n = new Map<string, number>();
  for (const e of list) { const v = hallName(e); if (v && v.length <= 20) n.set(v, (n.get(v) ?? 0) + 1); }
  const at = (v: string) => { const i = MAIN.findIndex((m) => v.startsWith(m) || (m !== '東京ドーム' && v.includes(m))); return i < 0 ? 99 : i; };
  return [...n].sort(([a, x], [b, y]) => at(a) - at(b) || y - x || a.localeCompare(b)).map(([v]) => v);
}

/** 検索の例：確かに載っている公演から、短くてよく知られた名前を2つ＋会場1つ */
export function liveExamples(list: EventCard[]): string[] {
  const names = [...new Set(list.filter((e) => liveTags(e.name).length).map(actName).filter((n) => n.length <= 12 && list.some((e) => e.name.includes(n))))].slice(0, 2);
  const v = liveVenues(list)[0];
  return v ? [...names, v] : names;
}
