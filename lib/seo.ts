import { queueFor } from './queues';
import { fmtRange } from './dates';
import type { EventCard } from './types';
import { areaWords, cityShort } from './areaWords';

/**
 * イベント詳細ページのタイトル・説明文（検索結果に出る文）。
 * 検索される言葉（イベント名＋年＋駐車場・シャトルバス・トイレ・交通規制）を入れる。
 * シャトルバスは公式情報に記載があるときだけ入れる（無いのに入れると、探している人を誤解させるため）。
 * 説明文は事実（日程・会場・公式情報の冒頭）だけで組み立て、推測は書かない。
 */
export function eventYearName(e: Pick<EventCard, 'name' | 'start_date'> & { end_date?: string }) {
  if (/20\d\d|\b\d\d\/\d\d\b/.test(e.name)) return e.name; // 「26/27」のように年が入っている名前には足さない
  // 年をまたぐ年末年始の行事（12月に始まり翌年まで）は、検索される新しい年（「初詣 2027」）を使う
  const y = Number(e.start_date.slice(0, 4));
  const year = e.start_date.slice(5, 7) === '12' && e.end_date && Number(e.end_date.slice(0, 4)) > y ? y + 1 : y;
  return `${e.name}${year}`;
}

/** 載っている情報の数（lib/queries.ts の cardFacts と同じ形。ここでは数だけ使う） */
type Facts = { parking: number; toilet: number; shuttle: number; tempParking: number; tempToilet: number; tempShuttle: number };

/**
 * タイトル（2026-12 見直し）：検索結果のスマホ表示で切れにくいよう、大事な言葉を前に。
 * 「臨時駐車場」は公式の臨時駐車場が載っているときだけ（無ければ「駐車場」）。
 * 交通規制は案内が載っているときだけ入れる（無いのに入れると、探している人を誤解させるため）。
 */
/**
 * タイトル用の短い名前（運営者の報告 2026-12：「MARUNOUCHI BRIGHT HOLIDAY「ハリー・ポッター」丸の内を彩る…」のように
 * 長い名前だと、検索結果で「駐車場・トイレ」まで届かずに切れていた）。20字を超える名前は、かっこ・副題の前で切る。
 * 画面の見出し（h1）・説明文は元の名前のまま。
 */
export function titleName(name: string): string {
  const n = name.trim();
  if (n.length <= 20) return n;
  const cut = n.split(/[「『【〈《（(～〜]|\s[-–—―ー~]\s|\s*[―—]\s*/)[0].trim();
  const base = cut.length >= 6 ? cut : n;
  // 幅で切る（英数字は全角の半分くらいの幅）。全角でおよそ24字まで
  let w = 0, i = 0;
  for (; i < base.length; i++) { w += /[\x20-\x7e]/.test(base[i]) ? 0.55 : 1; if (w > 24) break; }
  return i < base.length ? `${base.slice(0, i).trim()}…` : base;
}

/** 市区町村の名前（イベント名にその地名が入っていないときだけ。「大曲の花火」の大仙市は入れる） */
function cityArea(e: Pick<EventCard, 'name' | 'city'>): string {
  const c = cityShort(e.city ?? '');
  return c && !e.name.includes(c) && areaWords(e).includes(c) ? e.city : '';
}

/** 会場の中だけのページ（ライブ・スポーツ・lib/hall.ts）で載せているもの */
type Hall = { /** グッズの言葉（goodsWord・出さないときは空） */ goods: string; gate?: boolean; locker: boolean; only?: boolean };
export function eventTitle(e: EventCard, f?: Facts, hall?: Hall) {
  const hide = e.hide_cats ?? '';
  const hasShuttle = !hide.includes('shuttle') && (!!e.shuttle_info?.trim() || !!f?.shuttle);
  const hasTraffic = !!e.traffic_info?.trim();
  // 「イベント名＋駐車場 空き情報」でも引っかかるよう「空き情報」を入れる（運営者の依頼 2026-12）
  const topics = hall ? [...(hall.goods || hall.gate ? [hall.goods || '入場の列'] : []), ...(hall.locker ? ['コインロッカー'] : []), ...(hall.only ? [] : ['トイレ'])] : [f?.tempParking ? '臨時駐車場の空き情報' : '駐車場の空き情報', ...(hasShuttle ? ['シャトルバス'] : []), ...(hide.includes('toilet') ? [] : ['トイレ']), ...(hasTraffic ? ['交通規制'] : [])];
  // 会場名でも引っかかるよう、短くて1か所の会場名なら最後に添える（運営者の依頼 2026-12・切れても大事な言葉は前にある）
  const v = e.venue_name && e.venue_name.length <= 15 && !/[、,，/／]|ほか|各所|市内|町内|一帯|など/.test(e.venue_name) && !e.name.includes(e.venue_name) ? e.venue_name : '';
  // 開催エリア（市区町村）でも引っかかるよう、名前・会場名に含まれないときは添える（運営者の依頼 2026-12：「大仙市 臨時駐車場」など）
  const city = cityArea(e);
  const tail = [v, city && !(v && v.includes(cityShort(e.city))) ? city : ''].filter(Boolean).join('・');
  return `${eventYearName({ name: titleName(e.name), start_date: e.start_date, end_date: e.end_date })} ${topics.join('・')}と混雑状況${tail ? `（${tail}）` : ''}`;
}

/**
 * 説明文（2026-12 見直し）：日程・場所 → 載っている数（臨時・仮設は先に）→ 公式の案内の冒頭 → このページでできること。
 * 数は実際に載っているものだけ（0なら書かない）。全体はスマホの検索結果に収まるよう120字前後。
 */
export function eventDescription(e: EventCard, f?: Facts, hall?: Hall) {
  const clip = (s: string, n: number) => {
    const t = s.replace(/\s+/g, ' ').trim();
    return t.length > n ? `${t.slice(0, n)}…` : t;
  };
  const venue = e.venue_name && e.venue_name.length <= 25 ? e.venue_name : '';
  const place = `${e.prefecture}${e.city}${venue ? `・${venue}` : ''}`;
  if (hall) return `${e.name}の${[hall.goods, hall.gate && '入場の列', hall.locker && 'コインロッカーの空き', hall.only ? '' : 'トイレの混雑状況'].filter(Boolean).join('・')}がわかる「イベナウ！」。${fmtRange(e.start_date, e.end_date)}・${place}。${hall.only ? '' : `${hall.locker ? 'コインロッカーと館内のトイレの場所' : '館内のトイレの場所'}も確認できます。`}当日は来場者の投稿をリアルタイムで見られます。`;
  const counts = f ? [
    f.tempParking && `臨時駐車場${f.tempParking}か所`,
    f.tempToilet && `仮設トイレ${f.tempToilet}か所`,
    f.parking - f.tempParking > 0 && `周辺の駐車場${f.parking - f.tempParking}か所`,
    f.toilet - f.tempToilet > 0 && `トイレ${f.toilet - f.tempToilet}か所`,
  ].filter(Boolean).join('・') : '';
  const fact = e.parking_info?.trim() ? `駐車場：${clip(e.parking_info, 30)}` : e.shuttle_info?.trim() ? `シャトルバス：${clip(e.shuttle_info, 30)}` : '';
  // 先頭に「イベント名の駐車場・トイレ・混雑」：検索した言葉が説明文の最初で太字になり、選ばれやすい（運営者の依頼 2026-12）
  const hideT = (e.hide_cats ?? '').includes('toilet');
  // 「混雑状況がわかるサイト」と一目で伝わるように、サービス名も添える（運営者の依頼 2026-12）
  const city = cityArea(e);
  const lead = `${e.name}${city ? `（${city}）` : ''}の${f?.tempParking ? '臨時駐車場' : '駐車場'}の空き情報${hideT ? '・混雑状況' : `${queueFor({ ...e, genre_slug: '' }) === 'pray' ? '・参拝の列' : ''}・トイレの混雑状況`}がわかる「イベナウ！」。`;
  return [
    lead,
    `${fmtRange(e.start_date, e.end_date)}・${place}。`,
    counts && `${counts}の場所がわかります。`,
    fact && `${fact}。`,
    (e.hide_cats ?? '').includes('toilet') ? '当日は駐車場の空き・満車の投稿をリアルタイムで見られます。' : '当日は来場者の投稿で、空き・満車・混雑をリアルタイムで見られます。',
  ].filter(Boolean).join('');
}
