import { checkNote } from './noticeOptions';

/** 「ほかに何が知りたいですか？」の選択肢（運営者の判断 2026-12-28・モックで決定）。鍵は保存する値なので変えない */
export const WANTS = {
  shop: '🍔 売店の列', stall: '🍢 屋台の列', gate: '🚪 入場の列', goods: '🛍️ グッズ売り場の列', pray: '⛩️ 参拝の列', view: '🎆 見やすい場所',
  home: '🚶 帰り道の混雑', station: '🚉 帰りの駅の混雑', locker: '🔐 コインロッカー', rest: '🪑 休憩できる場所', trash: '🗑️ ゴミ箱の場所', smoke: '🚬 喫煙所', nurse: '🍼 授乳室',
  sale: '🎫 グッズの販売時間・整理券', seat: '👀 席からの見え方', end: '⏰ 終わる時間', exit: '🚶 退場にかかる時間', reentry: '🔁 再入場できるか', charm: '📿 御朱印・お守りの列', quiet: '🕒 空いている時間',
  allnight: '🚃 終夜運転・終電', dress: '👗 更衣室の列', dealer: '📚 お目当ての場所の列', food: '🍜 フードの列', stage: '🎪 ステージの混み具合', cloak: '🧳 荷物を預ける所の空き', setlist: '🎵 終演後のセットリスト',
  photo: '📸 写真を撮れる場所', trial: '🚗 体験・試乗の待ち時間', kids: '👧 子どもが遊べる所', lights: '💡 点灯時間・見ごろ', cold: '🧥 寒さ・足もとの様子', warm: '🔥 あたたまれる場所', dog: '🐕 犬の水飲み場・休む所',
  pass: '🏃 選手が通る時刻', road: '🚧 通れない道', free: '💺 自由席の空き', wait: '⏳ 待ち時間', lucky: '🎋 福笹・縁起物の列', beans: '👹 豆まきの時間・場所', bloom: '🌸 咲き具合', soldout: '🏷️ 売り切れた商品', other: '✏️ その他',
} as const;
export type Want = keyof typeof WANTS;

/**
 * そのイベントで聞く選択肢（6つ・画面ではこのあとに「その他」＝書き込み欄が付く）。イベントの種類ごとに変える（運営者の依頼 2026-12-29）：
 * 名前の言葉で上から順に見て、最初に合ったものを使う。もうページで見られるもの（入場・グッズ・参拝・お守り・屋台の列、ロッカー、トイレ、駐車場）は聞かない。
 */
const BY_NAME: [RegExp, Want[]][] = [
  [/コミックマーケット|コミケ|COMIC|コミティア|同人/i, ['dealer', 'dress', 'cloak', 'food', 'rest', 'station']],
  [/ドッグ|わんこ|愛犬/, ['dog', 'food', 'photo', 'rest', 'trash', 'quiet']],
  [/十日(えびす|ゑびす|恵比|戎)|十日ゑびす|えびす|ゑびす|戎神社|恵比須/, ['lucky', 'quiet', 'rest', 'road', 'station', 'trash']],
  [/だるま|市$|フリーマーケット|マルシェ|ボロ市|歳の市|がらくた|クリエーターズ|手作り/, ['soldout', 'quiet', 'food', 'rest', 'trash', 'station']],
  [/節分|豆まき/, ['beans', 'view', 'rest', 'quiet', 'station', 'nurse']],
  [/初日の出/, ['view', 'warm', 'cold', 'road', 'home', 'rest']],
  [/除夜|除夕|年越|二年まいり/, ['wait', 'allnight', 'warm', 'rest', 'cold', 'road']],
  [/花火/, ['view', 'exit', 'station', 'stall', 'cold', 'trash']],
  [/初詣|元旦|元朝|歳旦/, ['charm', 'quiet', 'photo', 'road', 'station', 'rest']],
  [/例大祭|参拝|神社|大社|神宮|八幡宮|天満宮|大師|不動尊/, ['charm', 'quiet', 'stall', 'road', 'station', 'rest']],
  [/イルミ|ライトアップ|ILLUMINATION|クリスマス|ドリミネーション|ランタン/i, ['lights', 'photo', 'quiet', 'food', 'cold', 'warm']],
  [/雪まつり|冬まつり|氷|かまくら|スノー/, ['cold', 'warm', 'photo', 'food', 'kids', 'road']],
  [/桜|梅|紅葉|菜の花|フラワー|園芸|GREEN×EXPO|チューリップ|ひまわり|あじさい/, ['bloom', 'photo', 'quiet', 'food', 'rest', 'road']],
];
const YEAR_END = /カウントダウン|COUNTDOWN|年越し|大晦日/i;
const SHOW = /ミュージカル|舞台|コント|歌劇|乱舞祭|ICE STORY|アイスショー/i;
const FEST = /フェス|FES|COUNTDOWN JAPAN|RADIO CRAZY|SONIC|STARZ|LIVE SDD|VIVA LA ROCK/i;

export function wantsFor(e: { name: string; big: boolean; live?: boolean; sports?: boolean }): Want[] {
  if (/駅伝|マラソン|ロードレース/.test(e.name)) return ['pass', 'view', 'road', 'station', 'warm', 'rest'];
  if (e.sports && /サーキット|グランプリ|SUPER GT|F1|MotoGP|8耐|レース|ラリー/i.test(e.name)) return ['view', 'food', 'exit', 'road', 'rest', 'trash'];
  if (e.sports) return /RIZIN|BOXING|プロレス|WRESTLE|相撲|格闘/i.test(e.name) ? ['seat', 'end', 'food', 'reentry', 'exit', 'smoke'] : ['free', 'seat', 'food', 'cold', 'exit', 'station'];
  if (e.live) {
    if (SHOW.test(e.name)) return ['end', 'seat', 'sale', 'photo', 'rest', 'station'];
    if (FEST.test(e.name)) return ['stage', 'food', 'cloak', 'reentry', 'rest', YEAR_END.test(e.name) ? 'allnight' : 'station'];
    if (YEAR_END.test(e.name)) return ['allnight', 'end', 'exit', 'sale', 'seat', 'cloak'];
    return ['sale', 'seat', 'end', 'exit', 'station', 'setlist'];
  }
  for (const [re, w] of BY_NAME) if (re.test(e.name)) return w;
  if (YEAR_END.test(e.name)) return ['view', 'allnight', 'food', 'warm', 'exit', 'road'];
  if (/サロン|モーター|オートメッセ|カーフェア|キャンピングカー|ショー/.test(e.name)) return ['trial', 'photo', 'food', 'cloak', 'quiet', 'station'];
  if (/トミカ|プラレール|キッズ|こども|子ども|恐竜/.test(e.name)) return ['wait', 'kids', 'soldout', 'nurse', 'food', 'quiet'];
  if (e.big) return ['wait', 'food', 'cloak', 'photo', 'rest', 'station'];
  return ['quiet', 'stall', 'view', 'road', 'station', 'trash'];
}

export const cleanPicks = (v: unknown): Want[] => (Array.isArray(v) ? [...new Set(v.filter((x): x is Want => typeof x === 'string' && Object.hasOwn(WANTS, x)))] : []);
export { checkNote };
