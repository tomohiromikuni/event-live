import { cleanTag, OFFICIAL_TAG } from './hashtags';
import { consensus, type Consensus } from './consensus';
import { ageMinutes } from './freshness';

/**
 * グッズ売り場の列（運営者の判断 2026-12-28・モックで決定・v23.56）。
 * 売り場は公演ごとに変わるので地図には出さず、施設（spots）とは別の表（goods_reports）で持つ＝駐車場・トイレの数や一覧に混ざらない。
 */
export const GOODS_OPTIONS = [
  { value: 'none', label: '並ばず買える', level: 0 },
  { value: 'some', label: '少し並ぶ', level: 1 },
  { value: 'long', label: '長い列', level: 3 },
] as const;
/** 「売り切れが出ている」（運営者の判断 2026-12-28）：何が売り切れたかは書かせず、公式の商品名（events.goods_items）があれば選んでもらう。無ければ X の検索に任せる。列の投稿とは別に数え、その日のあいだ出す */
export const GOODS_SOLD = { value: 'soldout', label: '売り切れあり', level: 4 } as const;
/** 「長い列」を押した人にだけ聞く、だいたいの人数（任意） */
export const GOODS_PEOPLE = [{ value: 50, ask: '50人くらい', show: '約50人' }, { value: 100, ask: '100人くらい', show: '約100人' }, { value: 200, ask: '200人以上', show: '200人以上' }] as const;
export const MAX_SHOPS = 5;

/** 公式で確かめられた売り場の名前（「／」区切り・5か所まで）。無ければ「グッズ売り場の列」1つだけ */
export const goodsShops = (s?: string | null): string[] =>
  [...new Set((s ?? '').split(/[／\n]/).map((x) => x.replace(/\s+/g, ' ').trim()).filter((x) => x && x.length <= 24))].slice(0, MAX_SHOPS);

/** 公式に載っている商品（「／」区切り・30点まで）。名前の最後の * は、サイズがある商品、+ は種類（絵柄・人ごと）がある商品の印（画面には出さない） */
export type GoodsItem = { name: string; sized: '' | 'size' | 'kind' };
export function goodsItems(s?: string | null): GoodsItem[] {
  const m = new Map<string, GoodsItem>();
  for (const x of (s ?? '').split(/[／\n]/)) {
    const name = x.replace(/[*＊+＋]\s*$/, '').replace(/\s+/g, ' ').trim();
    if (name && name.length <= 24 && !m.has(name)) m.set(name, { name, sized: /[*＊]\s*$/.test(x) ? 'size' : /[+＋]\s*$/.test(x) ? 'kind' : '' });
  }
  return [...m.values()].slice(0, 30);
}
export const GOODS_SIZES = [{ value: 'some', label: '一部サイズ', kind: '一部の種類', short: '一部' }, { value: 'all', label: '全サイズ', kind: '全種類', short: '全部' }] as const;
/** 「一部サイズ」「一部の種類」など、商品に合わせた言い方 */
export const partLabel = (v: string, sized: GoodsItem['sized']) => { const z = GOODS_SIZES.find((x) => x.value === v); return z ? (sized === 'kind' ? z.kind : z.label) : ''; };
/** 印を付けた形にもどす（管理画面の保存用） */
export const itemMark = (x: GoodsItem) => x.name + (x.sized === 'size' ? '*' : x.sized === 'kind' ? '+' : '');

type E = { name: string; genre_slug: string; venue_name: string | null; start_date: string; end_date: string; goods_on?: number; goods_shops?: string };
const EXPO_RE = /(幕張メッセ|ビッグサイト|東京国際展示場|インテックス大阪|ポートメッセ|Sky ?Expo|パシフィコ横浜|マリンメッセ|ツインメッセ|北九州メッセ)/i;
const SPORTS_RE = /(スタジアム|ドーム|アリーナ|球場|競技場|サーキット|スピードウェイ|国技館|武道館)/;
/**
 * グッズ売り場の列を出すイベントか（運営者の判断 2026-12-28「ライブやスポーツも、グッズ販売がある場合は入れる」）：
 * 公式に売り場の案内があるもの／ライブ・フェス／展示場の催し／スタジアム・国技館などのスポーツ。31日を超える長いものは出さない。
 * 管理画面で「出す／出さない」を選べる（goods_on：1／-1・0＝自動）
 */
export function hasGoods(e: E): boolean {
  if (e.goods_on) return e.goods_on > 0;
  if (goodsShops(e.goods_shops).length) return true;
  if ((Date.parse(e.end_date) - Date.parse(e.start_date)) / 86400_000 > 30) return false;
  return e.genre_slug === 'music' || (e.genre_slug === 'sports' && SPORTS_RE.test(e.venue_name ?? '')) || EXPO_RE.test(e.venue_name ?? '');
}

/** 出演者・催しの名前（会場名と「公演」を外したもの） */
export function goodsName(e: { name: string; venue_name: string | null }): string {
  let n = e.name.replace(/「[^」]*」|（[^）]*）|\([^)]*\)|公演|20\d\d/g, ' ');
  if (e.venue_name) n = n.split(e.venue_name).join(' ');
  return n.replace(/\s+/g, ' ').trim() || e.name;
}
/** 何が売り切れたかを X で探すリンク（新しい順） */
export const goodsXSearch = (name: string) => `https://x.com/search?q=${encodeURIComponent(`${name} (グッズ OR 物販) (売り切れ OR 売切 OR 完売)`)}&f=live`;
/** 共有に付けるタグ：#イベナウ＋出演者・催しの名前（会場名と「公演」を外したもの）。管理画面でタグを決めていれば、それを使う */
export function goodsTags(e: { name: string; venue_name: string | null; hashtags?: string | null }): string[] {
  const own = (e.hashtags ?? '').split(/[\s,、]+/).map((t) => cleanTag(t));
  const n = goodsName(e);
  return [...new Set([OFFICIAL_TAG, ...(own.some(Boolean) ? own : [cleanTag(n)])].filter((t): t is string => !!t))].slice(0, 4);
}

export type GoodsReport = { item: string; size: string; id: number; shop: string; value: string; label: string; level: number; people: number; created_at: number; who: string };
/** 売り場の「いまの列」。トイレと同じ多数決。1時間以上前のものは出さない。人数は「長い列」の人の中でいちばん多い答え（同じ数に割れたら出さない） */
export function goodsNow(all: GoodsReport[], shop: string, now: number): (Consensus<GoodsReport> & { people: string }) | null {
  const list = all.filter((r) => r.shop === shop && r.value !== GOODS_SOLD.value);
  const c = consensus(list, now);
  if (!c || ageMinutes(c.report.created_at, now) >= 60) return null;
  let people = '';
  if (c.report.value === 'long') {
    const last = new Map<string, GoodsReport>();
    for (const r of [...list].sort((a, b) => a.created_at - b.created_at)) if (ageMinutes(r.created_at, now) < (c.stale ? 60 : 30)) last.set(r.who, r);
    const n = GOODS_PEOPLE.map((p) => ({ p, n: [...last.values()].filter((r) => r.value === 'long' && r.people === p.value).length })).sort((a, b) => b.n - a.n);
    if (n[0].n > 0 && n[0].n > n[1].n) people = n[0].p.show;
  }
  return { ...c, people };
}
/** 売り切れが出ていると教えてくれた人数と、最後の時刻 */
export function goodsSold(all: GoodsReport[], shop: string): { n: number; at: number } | null {
  const l = all.filter((r) => r.shop === shop && r.value === GOODS_SOLD.value);
  return l.length ? { n: new Set(l.map((r) => r.who)).size, at: Math.max(...l.map((r) => r.created_at)) } : null;
}
/** 商品ごとの売り切れ（教えてくれた人が多い順・今日の分）。1人だけのときは「かも」と弱めて出す。サイズは多いほう（同じ数なら「一部」） */
export function goodsSoldItems(all: GoodsReport[], shop: string, items: GoodsItem[]): { item: string; n: number; at: number; label: string }[] {
  return items.map(({ name: item, sized }) => {
    const l = all.filter((r) => r.shop === shop && r.item === item), who = (size: string) => new Set(l.filter((r) => r.size === size).map((r) => r.who)).size;
    const n = new Set(l.map((r) => r.who)).size, a = who('all'), b = who('some');
    return { item, n, at: Math.max(0, ...l.map((r) => r.created_at)), label: `${sized && a + b ? partLabel(a > b ? 'all' : 'some', sized) : ''}売り切れ${n > 1 ? '' : 'かも'}` };
  }).filter((x) => x.n).sort((a, b) => b.n - a.n || b.at - a.at);
}
