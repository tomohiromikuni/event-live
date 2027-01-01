import { cleanTag, dedupe, LIVE_MAX, OFFICIAL_TAG } from './hashtags';
import { cutVenue, liveTags } from './liveTags';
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
/** 「売り切れが出ている」（運営者の判断 2026-12-28）：何が売り切れたかは書かせず、公式の商品名（events.goods_items）があれば選んでもらう。列の投稿とは別に数え、その日のあいだ出す */
export const GOODS_SOLD = { value: 'soldout', label: '売り切れあり', level: 4 } as const;
/** 「販売は終わっていた」（運営者の了承 2026-12-28・v23.83）：ライブ中・終演後に買えるかは公演ごとにちがうため。ライブ・試合が始まってからだけボタンを出す（lib/gateFirst.ts の goodsEndFrom） */
export const GOODS_END = { value: 'ended', label: '販売は終わっていた', level: 4 } as const;
/** 事前に注文したグッズの受け取りの列（運営者の依頼 2026-12-28）：売り場の名前に「受け取り」があれば、買う列とは別の言い方にする */
export const isPickup = (shop: string) => /受け?取/.test(shop);
export const PICKUP_NONE = 'すぐ受け取れる';
/** 商品ごとの投稿：goods_reports の item に商品名を入れる＝列の投稿とは混ぜない。いま受け付けるのは売り切れだけ（まだある・残りわずかは v23.94 でやめた＝前の投稿を管理ページで読むために残す） */
export const ITEM_OPTIONS = [
  { value: 'it_in', label: 'まだある', level: 0 },
  { value: 'it_few', label: '残りわずか', level: 1 },
  { value: 'soldout', label: '売り切れ', level: 4 },
] as const;
/** 「👎 誤った情報」（運営者の依頼 2026-12-28）：2人以上で、売り切れの人数以上になると、その商品の今日の投稿が消える（lib/goodsTips.ts の voteBad） */
export const GOODS_BAD = { value: 'it_bad', label: '👎 誤った情報', level: 0 } as const;
export const badCount = (all: GoodsReport[], shop: string, item: string) => new Set(all.filter((r) => r.shop === shop && r.item === item && r.value === GOODS_BAD.value).map((r) => r.who)).size;
/** 「長い列」を押した人にだけ聞く、だいたいの人数（任意） */
export const GOODS_PEOPLE = [{ value: 50, ask: '50人くらい', show: '約50人' }, { value: 100, ask: '100人くらい', show: '約100人' }, { value: 200, ask: '200人以上', show: '200人以上' }] as const;
/** 参拝の列は桁がちがうので別の目安（運営者の依頼 2026-12-28） */
export const PRAY_PEOPLE = [{ value: 100, ask: '100人くらい', show: '約100人' }, { value: 500, ask: '500人くらい', show: '約500人' }, { value: 1000, ask: '1000人以上', show: '1000人以上' }] as const;
/** 会場の規模で人数の目安を変える（運営者の依頼 2026-12-28・グッズの列と入場の列）：L＝ドーム・スタジアム・展示場、M＝アリーナ・武道館など（約8千〜2万人）、S＝それ以外 */
export type Scale = 'S' | 'M' | 'L';
const MID_PEOPLE = [{ value: 100, ask: '100人くらい', show: '約100人' }, { value: 300, ask: '300人くらい', show: '約300人' }, { value: 500, ask: '500人以上', show: '500人以上' }] as const;
const MID_RE = /アリーナ|ARENA|武道館|国技館|体育館|サンドーム|マリンメッセ|北九州メッセ|西日本総合展示場|大阪城ホール|ガイシホール|ワールド記念ホール|朱鷺メッセ|ガーデンシアター/i;
const LARGE_RE = /ドーム(?!シティ)|スタジアム|球場|競技場|ラグビー場|サーキット|メッセ|展示場|展示館|ビッグサイト|インテックス|Sky ?Expo|エスコンフィールド|ZOZOマリン|ピースウイング/i;
export function scaleOf(e: { name: string; venue_name: string | null }): Scale {
  const v = e.venue_name ?? '';
  return MID_RE.test(v) ? 'M' : LARGE_RE.test(v) ? 'L' : /フェス|\bFES/i.test(e.name) ? 'M' : 'S';
}
type People = { value: number; ask: string; show: string };
export const peopleFor = (shop: string, scale: Scale = 'S'): readonly People[] => (shop === 'q:pray' || scale === 'L' ? PRAY_PEOPLE : scale === 'M' ? MID_PEOPLE : GOODS_PEOPLE);
/** ふだんのボタンのいちばん上に届いた列だけに出す、もっと上の人数。最後の数字が規模ごとの上限（運営者の依頼 2026-12-31） */
const MORE: Record<Scale, number[]> = { S: [300, 500, 1000], M: [1000, 2000, 3000, 5000], L: [2000, 3000, 5000, 10000] };
const morePeople = (shop: string, scale: Scale): People[] => MORE[shop === 'q:pray' ? 'L' : scale].map((n) => { const s = `${n >= 10000 ? `${n / 10000}万` : n}人以上`; return { value: n, ask: s, show: s }; });
/** 人数のボタン3つ：ふだんは会場の規模どおり。いまの列がいちばん上の人数に届いていたら「1つ下・いま・1つ上」に（一度に上がるのは1段だけ） */
export function peopleAskFor(shop: string, scale: Scale, now: number): readonly People[] {
  const base = peopleFor(shop, scale), all = [...base, ...morePeople(shop, scale)], i = all.findIndex((p) => p.value === now);
  return i < base.length - 1 ? base : all.slice(Math.min(i - 1, all.length - 3), i + 2);
}
/** 表示の言葉（目安を変える前の投稿の数字も読めるように、ほかの段階の言い方も見る） */
export const peopleShow = (shop: string, scale: Scale, value: number) => [...peopleFor(shop, scale), ...morePeople(shop, scale), ...GOODS_PEOPLE, ...PRAY_PEOPLE].find((p) => p.value === value)?.show ?? '';
export const MAX_SHOPS = 5;

/** 公式で確かめられた売り場の名前（「／」区切り・5か所まで）。無ければ「グッズ売り場の列」1つだけ */
export const goodsShops = (s?: string | null): string[] =>
  [...new Set((s ?? '').split(/[／\n]/).map((x) => x.replace(/\s+/g, ' ').trim()).filter((x) => x && x.length <= 24))].slice(0, MAX_SHOPS);

/**
 * 公式に載っている商品（「／」か改行の区切り・120点まで）。書き方（運営者の依頼 2026-12-28・v23.72「種類はなるべく細かく・サイズも・見づらくならないように整理」）：
 * 「■ウェア」＝そこから下の分類／「Tシャツ（黒）[S,M,L,XL]」＝サイズや種類が公式で分かる商品（1つずつ選べる）／最後の * は中身の分からないサイズ、+ は種類がある商品／うしろに空白と https://… で商品ページ
 */
export type GoodsItem = { name: string; sized: '' | 'size' | 'kind'; opts: string[]; cat: string; url: string };
export const MAX_ITEMS = 120;
const SIZE_RE = /^(\d?[SMLX]{1,4}|\d*XL|F|FREE|フリー|キッズ.*|\d{2,3}([〜~-]\d{2,3})?(cm)?)$/i;
export function goodsItems(s?: string | null): GoodsItem[] {
  const m = new Map<string, GoodsItem>();
  let cat = '';
  for (const raw of (s ?? '').split(/[／\n]/)) {
    const lk = /\s+(https?:\/\/\S+)\s*$/.exec(raw), url = lk?.[1] ?? '', x = lk ? raw.slice(0, lk.index) : raw;
    if (/^\s*■/.test(x)) { cat = x.replace(/^\s*■/, '').trim().slice(0, 12); continue; }
    const br = /[[［]([^\]］]*)[\]］]\s*$/.exec(x);
    const opts = br ? [...new Set(br[1].split(/[,，、]/).map((o) => o.trim()).filter((o) => o && o.length <= 16 && o !== 'some' && o !== 'all'))].slice(0, 24) : [];
    const name = (br ? x.slice(0, br.index) : x).replace(/[*＊+＋]\s*$/, '').replace(/\s+/g, ' ').trim();
    if (!name || name.length > 48 || m.has(name)) continue;
    m.set(name, { name, cat, opts, url, sized: opts.length ? (opts.every((o) => SIZE_RE.test(o)) ? 'size' : 'kind') : /[*＊]\s*$/.test(x) ? 'size' : /[+＋]\s*$/.test(x) ? 'kind' : '' });
  }
  return [...m.values()].slice(0, MAX_ITEMS);
}
export const GOODS_SIZES = [{ value: 'some', label: '一部サイズ', kind: '一部の種類', short: '一部' }, { value: 'all', label: '全サイズ', kind: '全種類', short: '全部' }] as const;
/** 「一部サイズ」「一部の種類」・サイズの名前（「S・M」）など、商品に合わせた言い方 */
export const partLabel = (v: string, sized: GoodsItem['sized']) => { const z = GOODS_SIZES.find((x) => x.value === v); return z ? (sized === 'kind' ? z.kind : z.label) : v.split(',').join('・'); };
/** 保存する形にもどす（管理画面用・分類も残す） */
export function goodsItemsText(items: GoodsItem[]): string {
  let cat = '';
  return items.flatMap((x) => { const head = x.cat !== cat ? [`■${(cat = x.cat)}`] : []; return [...head, x.name + (x.opts.length ? `[${x.opts.join(',')}]` : x.sized === 'size' ? '*' : x.sized === 'kind' ? '+' : '') + (x.url ? ` ${x.url}` : '')]; }).join('／');
}
/** 商品の種類（似た商品を見つける・分類の無い長い一覧をまとめるときに使う）。分からなければ '' */
const TYPES: [RegExp, string, string][] = [
  [/ロンT|ロングスリーブ|長袖/, 'ロンT', 'ウェア'], [/Tシャツ|T-?shirt|\bTee\b/i, 'Tシャツ', 'ウェア'], [/パーカー|フーディ|hoodie/i, 'パーカー', 'ウェア'], [/スウェット|トレーナー|クルーネック/, 'スウェット', 'ウェア'],
  [/ジャケット|ブルゾン|コーチジャケ|ジャージ/, 'ジャケット', 'ウェア'], [/ユニフォーム|レプリカ/, 'ユニフォーム', 'ウェア'], [/キャップ|ハット|ニット帽|ビーニー/, '帽子', 'ウェア'], [/靴下|ソックス/, 'ソックス', 'ウェア'],
  [/マフラー(?!タオル)/, 'マフラー', 'タオル・防寒'], [/タオル/, 'タオル', 'タオル・防寒'], [/ブランケット/, 'ブランケット', 'タオル・防寒'],
  [/ペンライト|ライトスティック|サイリウム|リングライト/, 'ペンライト', '応援グッズ'], [/うちわ/, 'うちわ', '応援グッズ'], [/リストバンド|ラバーバンド|シリコンバンド/, 'リストバンド', '応援グッズ'],
  [/パンフレット|プログラム|写真集|フォトブック/, 'パンフレット', '本・カード'], [/トレカ|トレーディング|カード/, 'カード', '本・カード'], [/ポスター/, 'ポスター', '本・カード'], [/フォトセット|フォトシート|ブロマイド|生写真|ポストカード/, '写真', '本・カード'], [/ファイル/, 'クリアファイル', '本・カード'],
  [/アクリルスタンド|アクスタ/, 'アクリルスタンド', '小物'], [/キーホルダー|キーリング|チャーム/, 'キーホルダー', '小物'], [/ステッカー|シール/, 'ステッカー', '小物'], [/缶バッジ|バッジ|ピンズ/, 'バッジ', '小物'], [/ポーチ/, 'ポーチ', '小物'], [/トート|バッグ|サコッシュ|巾着/, 'バッグ', '小物'],
  [/ぬいぐるみ|マスコット/, 'ぬいぐるみ', '小物'], [/タンブラー|ボトル|マグ|グラス|枡/, 'カップ・ボトル', '小物'], [/ケース/, 'ケース', '小物'],
];
export const goodsType = (name: string) => TYPES.find(([re]) => re.test(name))?.[1] ?? '';
/** 商品名が分からない公演で、押すだけで選べる商品の種類（運営者の指摘 2026-12-31：名前を書く人がいなかった） */
export const QUICK_ITEMS = ['Tシャツ', 'タオル', 'ペンライト', 'うちわ', 'アクリルスタンド', 'キーホルダー', 'バッグ', 'パンフレット'];
/** 見やすいように分類ごとにまとめる（公式の分類があればそれ・無ければ商品の種類から）。8点までは分けない */
export function goodsGroups(items: GoodsItem[]): { cat: string; items: GoodsItem[] }[] {
  if (items.length <= 8 && !items.some((x) => x.cat)) return [{ cat: '', items }];
  const m = new Map<string, GoodsItem[]>();
  for (const x of items) { const c = x.cat || (TYPES.find(([re]) => re.test(x.name))?.[2] ?? 'そのほか'); m.set(c, [...(m.get(c) ?? []), x]); }
  return [...m].map(([cat, l]) => ({ cat, items: l })).sort((a, b) => Number(a.cat === 'そのほか') - Number(b.cat === 'そのほか'));
}

type E = { name: string; genre_slug: string; venue_name: string | null; start_date: string; end_date: string; goods_on?: number; goods_shops?: string };
export const EXPO_RE = /(幕張メッセ|ビッグサイト|東京国際展示場|インテックス大阪|ポートメッセ|Sky ?Expo|パシフィコ横浜|マリンメッセ|ツインメッセ|北九州メッセ)/i;
const SPORTS_RE = /(スタジアム|ピースウイング|ドーム|アリーナ|球場|競技場|ラグビー場|サーキット|スピードウェイ|国技館|武道館)/;
/**
 * グッズ売り場の列を出すイベントか（運営者の判断 2026-12-28「ライブやスポーツも、グッズ販売がある場合は入れる」）：
 * 公式に売り場の案内があるもの／ライブ・フェス／展示場の催し／スタジアム・国技館などのスポーツ。31日を超える長いものは出さない。
 * 管理画面で「出す／出さない」を選べる（goods_on：1／-1・0＝自動）
 */
export function hasGoods(e: E): boolean {
  if (e.goods_on) return e.goods_on > 0;
  return goodsShops(e.goods_shops).length > 0 || isIndoorShow(e);
}
/** サッカーの試合のグッズは列だけ（運営者の依頼 2026-12-28）：売り切れ・商品の一覧・前回の売り切れは出さず、公式のグッズ探しもしない */
export const isSoccer = (e: { name: string; genre_slug?: string }) => e.genre_slug === 'sports' && !/ラグビー|バスケ|バレー|ハンドボール|アメフト|野球/.test(e.name) && /サッカー|天皇杯|皇后杯|Jリーグ|ルヴァン|J[1-3]|マリノス|トリコロールフェスタ|SAMURAI BLUE|FC|F・/.test(e.name);
/** 見出し・タイトルの言葉（出さないイベントは空・受け取りだけの公演は「受け取りの列」） */
export function goodsWord(e: E): string {
  const s = goodsShops(e.goods_shops);
  return !hasGoods(e) ? '' : s.length > 0 && s.every(isPickup) ? 'グッズ受け取りの列' : isSoccer(e) ? 'グッズの列' : 'グッズの列・売り切れ';
}
/** ライブ・フェス／展示場の催し／スタジアムなどのスポーツ（31日を超える長いものは除く） */
export function isIndoorShow(e: Pick<E, 'genre_slug' | 'venue_name' | 'start_date' | 'end_date'>): boolean {
  if ((Date.parse(e.end_date) - Date.parse(e.start_date)) / 86400_000 > 30) return false;
  return e.genre_slug === 'music' || (e.genre_slug === 'sports' && SPORTS_RE.test(e.venue_name ?? '')) || EXPO_RE.test(e.venue_name ?? '');
}

/** 出演者・催しの名前（会場名と「公演」を外したもの） */
export function goodsName(e: { name: string; venue_name: string | null }): string {
  let n = e.name.replace(/「[^」]*」|（[^）]*）|\([^)]*\)|公演|20\d\d/g, ' ');
  if (e.venue_name) n = n.split(e.venue_name).join(' ');
  return n.replace(/\s+/g, ' ').trim() || e.name;
}
/** 共有に付けるタグ：#イベナウ＋出演者・催しの名前（会場名と「公演」を外したもの）。管理画面でタグを決めていれば、それを使う */
export function goodsTags(e: { name: string; venue_name: string | null; hashtags?: string | null }): string[] {
  const own = (e.hashtags ?? '').split(/[\s,、]+/).map((t) => cleanTag(t));
  const live = liveTags(e.name); // 名前・略称・ファンの呼び名（運営者の依頼 2026-12-31）
  return dedupe([OFFICIAL_TAG, ...own, ...live, ...(own.some(Boolean) || live.length ? [] : [cleanTag(cutVenue(goodsName(e).replace(/第\s*\d+\s*回/, '')))])]).slice(0, LIVE_MAX);
}

export type GoodsReport = { item: string; size: string; id: number; shop: string; value: string; label: string; level: number; people: number; created_at: number; who: string };
/** 売り場の「いまの列」。トイレと同じ多数決。1時間以上前のものは出さない。人数は「長い列」の人の中でいちばん多い答え（同じ数に割れたら出さない） */
export type LineNow = Consensus<GoodsReport> & { people: string; /** そのままの人数（次の人の「いまも」「さらに伸びた」で使う） */ peopleN: number; /** 30分以内に「さらに伸びた」 */ up: boolean; /** そのあとに「少し減った」 */ down: boolean; /** 「長い列」が続いている時間（10分以上のとき） */ lasting: string; /** いちばん新しい「長い列」のあとに、空いているほうの投稿（まだ少数） */ less: GoodsReport | null };
/** 列の投稿の size に入れる印：「さらに伸びた」「いまも長い列」（運営者の依頼 2026-12-29。列の投稿では、ほかに size を使わない） */
export const LINE_UP = 'up', LINE_SAME = 'same', LINE_MORE = 'more', LINE_DOWN = 'down'; // down＝少し減った（v26.8）。 more＝いちばん上の人数より多いと選んだ
/** 「さらに伸びた」の人数：いまの1つ上（規模ごとの上限まで＝MORE・分からなければ 0） */
export const nextPeople = (shop: string, scale: Scale, n: number) => (n ? [...peopleFor(shop, scale), ...morePeople(shop, scale)].find((p) => p.value > n)?.value ?? n : 0);
/** 「さらに伸びた」を押したあとに選ぶ人数：いまより上を3つまで（上限に届いていれば上限だけ・運営者の依頼 2026-12-31） */
export const upPeople = (shop: string, scale: Scale, n: number): readonly People[] => { const all = [...peopleFor(shop, scale), ...morePeople(shop, scale)], up = all.filter((p) => p.value > n).slice(0, 3); return up.length ? up : all.slice(-1); };
/** 「少し減った」を押したあとに選ぶ人数：いまのすぐ下の3つ＝1列（人数が分からないときは、ふだんの3つ・運営者の依頼 2026-12-31） */
export const downPeople = (shop: string, scale: Scale, n: number): readonly People[] => (n ? [...peopleFor(shop, scale), ...morePeople(shop, scale)].filter((p) => p.value < n).slice(-3) : peopleFor(shop, scale));
/** この投稿の人数のボタンの起点：いまの列（この投稿を除く）の人数。「さらに伸びた」なら1つ上 */
export const askFrom = (all: GoodsReport[], r: { id: number; size: string }, shop: string, now: number, scale: Scale) => {
  const c = goodsNow(all.filter((x) => x.id !== r.id), shop, now, scale), n = c?.report.value === 'long' ? c.peopleN : 0;
  return r.size === LINE_UP ? nextPeople(shop, scale, n) : n;
};
/** お礼の画面で人数を聞くか：「長い列」だけ。「さらに伸びた」「少し減った」（もう選んだ）・「いまも同じ状態」（人数がもう出ている）では聞かない（運営者の依頼 2026-12-31） */
export const asksPeople = (all: GoodsReport[], r: GoodsReport, shop: string, now: number, scale: Scale) => r.value === 'long' && r.size !== LINE_UP && r.size !== LINE_DOWN && !(r.size === LINE_SAME && askFrom(all, r, shop, now, scale) > 0);
/** 1時間をすぎた列の投稿は「いまの状況」には使わず、「最後の投稿 ○時間○分前」として薄く出す（6時間まで・運営者の指摘 2026-12-31：投稿が消えたように見えた） */
export const LAST_LINE_MS = 6 * 3600_000;
export const lastLine = (all: GoodsReport[], shop: string, now: number): GoodsReport | null =>
  all.filter((r) => r.shop === shop && !r.item && r.value !== GOODS_SOLD.value && now - r.created_at < LAST_LINE_MS).sort((a, b) => b.created_at - a.created_at)[0] ?? null;
export function goodsNow(all: GoodsReport[], shop: string, now: number, scale: Scale = 'S'): LineNow | null {
  const list = all.filter((r) => r.shop === shop && !r.item && r.value !== GOODS_SOLD.value);
  const c = consensus(list, now);
  if (!c || ageMinutes(c.report.created_at, now) >= 60) return null;
  let peopleN = 0, up = false, down = false, lasting = '', less: GoodsReport | null = null;
  if (c.report.value === 'long') {
    const last = new Map<string, GoodsReport>();
    for (const r of [...list].sort((a, b) => a.created_at - b.created_at)) if (ageMinutes(r.created_at, now) < (c.stale ? 60 : 30)) last.set(r.who, r);
    const long = [...last.values()].filter((r) => r.value === 'long');
    // 「さらに伸びた」「少し減った」・もっと上の人数のあとは、それより前の人数は数えない（引きついだ人数の数で負けて、上がらなくなるため）
    const upAt = Math.max(0, ...long.filter((r) => r.size === LINE_UP || r.size === LINE_DOWN || r.size === LINE_MORE).map((r) => r.created_at));
    const tr = long.filter((r) => r.size === LINE_UP || r.size === LINE_DOWN).sort((a, b) => b.created_at - a.created_at)[0]?.size; // いちばん新しい変化
    up = !c.stale && tr === LINE_UP; down = !c.stale && tr === LINE_DOWN;
    const vals = long.filter((r) => r.people > 0 && r.created_at >= upAt).sort((a, b) => b.created_at - a.created_at).map((r) => r.people); // 新しい順
    const n = [...new Set(vals)].map((v) => ({ v, n: vals.filter((x) => x === v).length })).sort((a, b) => b.n - a.n);
    if (n.length) peopleN = n[0].v; // 同じ票数なら新しいほう（消えると「さらに伸びた」で上げられなくなる）
    // 続いている時間：いちばん新しい「長い列」から、ほかの答えか1時間の空きが出るまでさかのぼる（投稿は90分前までしか持っていないので、長いものは「1時間以上」）
    let from = c.report.created_at;
    for (const r of [...list].sort((a, b) => b.created_at - a.created_at)) {
      if (r.created_at > from) { if (r.value !== 'long') break; continue; }
      if (r.value !== 'long' || from - r.created_at > 3600_000) break;
      from = r.created_at;
    }
    if (!c.stale) less = [...last.values()].filter((r) => (r.value === 'none' || r.value === 'some') && r.created_at > c.report.created_at).sort((a, b) => b.created_at - a.created_at)[0] ?? null;
    const m = Math.floor((c.report.created_at - from) / 60_000);
    if (!c.stale && m >= 10) lasting = m >= 60 ? '1時間以上' : `約${Math.floor(m / 5) * 5}分`;
  }
  return { ...c, people: peopleN ? peopleShow(shop, scale, peopleN) : '', peopleN, up, down, lasting, less };
}
/** 売り切れが出ていると教えてくれた人数と、最後の時刻（商品を選んだ人も入れる） */
export function goodsSold(all: GoodsReport[], shop: string): { n: number; at: number } | null {
  const l = all.filter((r) => r.shop === shop && r.value === GOODS_SOLD.value);
  return l.length ? { n: new Set(l.map((r) => r.who)).size, at: Math.max(...l.map((r) => r.created_at)) } : null;
}
export type SoldItem = { item: string; n: number; at: number; label: string; opts: { name: string; n: number }[] };
/**
 * 商品ごとの売り切れ（教えてくれた人が多い順・今日の分）。1人だけのときは「かも」と弱めて出す。
 * サイズ・種類の名前が分かる商品は、どれが売り切れか（opts）も。分からない商品は多いほう（同じ数なら「一部」）
 */
export function goodsSoldItems(all: GoodsReport[], shop: string | null, items: GoodsItem[]): SoldItem[] {
  return items.map(({ name: item, sized, opts: names }) => {
    const l = all.filter((r) => (shop === null || r.shop === shop) && r.item === item && r.value === GOODS_SOLD.value), who = (f: (r: GoodsReport) => boolean) => new Set(l.filter(f).map((r) => r.who)).size;
    const n = who(() => true), at = Math.max(0, ...l.map((r) => r.created_at));
    const opts = names.map((o) => ({ name: o, n: who((r) => r.size === 'all' || r.size.split(',').includes(o)) })).filter((o) => o.n);
    const a = who((r) => r.size === 'all'), b = who((r) => r.size === 'some');
    const part = opts.length ? (opts.length === names.length && opts.every((o) => o.n > 1 || n === 1) ? 'all' : 'some') : a + b ? (a > b ? 'all' : 'some') : '';
    return { item, n, at, opts, label: `${sized && part ? partLabel(part, sized) : ''}売り切れ${(opts.length ? opts.some((o) => o.n > 1) : n > 1) ? '' : 'かも'}` };
  }).filter((x) => x.n).sort((a, b) => b.n - a.n || b.at - a.at);
}

/** 商品1つの売り切れ（今日のあいだ）。first＝最初に見つけた時刻。間違いは「👎 誤った情報」で消える */
export function itemSold(all: GoodsReport[], shop: string, it: GoodsItem): (SoldItem & { first: number }) | null {
  const s = goodsSoldItems(all, shop, [it])[0];
  return s ? { ...s, first: Math.min(...all.filter((r) => r.shop === shop && r.item === it.name && r.value === GOODS_SOLD.value).map((r) => r.created_at)) } : null;
}

/** 前回（同じ出演者の別の公演・同じ催しの前の日）の売り切れ。items は最初に売り切れの投稿があった時刻の早い順 */
export type PastGoods = { date: string; venue: string; same: boolean; items: { item: string; at: string; label: string; n: number }[]; long: string };
/** 似た商品（名前が同じか、同じ種類＝Tシャツどうしなど）の前回の売り切れ */
export const similarPast = (name: string, past: PastGoods | null) => past?.items.find((x) => x.item === name) ?? (goodsType(name) ? past?.items.find((x) => goodsType(x.item) === goodsType(name)) : undefined);
const VENUE_WORD = /\S*(ドーム|アリーナ|武道館|スタジアム|ホール|メッセ|シアター|競技場|国技館|体育館|城ホール|公会堂|ビッグサイト|インテックス)\S*/g;
/** 同じ出演者・同じ催しの公演か（ツアーの別会場・去年の公演）。会場名・年・回数・「公演」「ツアー」を外して比べる */
const actKey = (name: string) => name.replace(/「[^」]*」|（[^）]*）|\([^)]*\)|第\d+回|vol\.?\s*\d+|20\d\d/gi, ' ').replace(VENUE_WORD, ' ').replace(/(ライブ)?(ツアー|公演)|\b(LIVE|TOUR|CONCERT)\b/gi, ' ').normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase();
export function sameAct(a: string, b: string): boolean {
  const [x, y] = [actKey(a), actKey(b)].sort((p, q) => p.length - q.length);
  if (!x) return false;
  if (x === y) return true;
  // 「福山雅治」と「福山雅治 冬の大感謝祭」：短いほうが、長いほうの頭の言葉とぴったり同じ
  return x.length >= 3 && y.startsWith(`${x} `) && !/^(the|starto|年越し|カウントダウン|全国.*)$/.test(x);
}
