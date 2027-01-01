import 'server-only';
import { hallPage } from './hall';
import { cleanNote } from './noteClean';
import Anthropic from '@anthropic-ai/sdk';
import { one, q, type Q } from './db';
import { distanceM, findFacilityByName, findNearbyByPartialName, findStopByName } from './osm';
import { todayJST, addDays } from './dates';
import { gatherOfficialTexts } from './collect/enrich';
import { fetchBinary } from './collect/web';
import { newYearChecks, searchAgainWindow, tempDue } from './tempSchedule';
import { createHash } from 'node:crypto';
import { goodsShops, hasGoods } from './goods';
import { cleanNotice, noticeItems } from './notice';
import { getSetting, setSetting } from './collect/run';
import { collectModel, extractorReady } from './collect/extract';
import { addSpend, BLOCKED_DOMAINS, costYen, discoverSettings, monthSpend, parseUrls } from './collect/discover';

/**
 * 公式の「仮設トイレ・臨時駐車場・シャトルバス乗り場」（イベナウのいちばん価値のある情報）。
 * 公式サイト・ガイドマップに名前つきで書かれたものだけを取り込む（推測しない）。
 * - 名前から地図の位置を探せたもの（会場から3km以内）は地図に「臨時／仮設」の印で出す（位置は目安）
 * - 探せなかったものは、カードの一覧に名前だけ出す（「地図の位置は未確認」）
 * source = 'official_temp'。常設（OpenStreetMap）と見た目で区別する。
 */
export const TEMP_SOURCE = 'official_temp';
type Kind = 'toilet' | 'parking' | 'shuttle';
export type TempItem = { kind: Kind; name: string; note: string; is_place?: boolean; /** イベントのために臨時に設けるものか（false＝駅のトイレなど常設のものを案内しているだけ・2026-12） */ temporary?: boolean; /** 読んだページ・PDFのURL（出典として一覧に出す・2026-12） */ src?: string };

/** 場所の名前ではないもの（屋台の料理・催しの名前など）。AI がまちがえて臨時駐車場・仮設トイレとして読んだものを外す（2026-12：「カニ汁」が臨時駐車場に入った） */
export const NOT_PLACE_RE = /(汁|鍋|焼き|そば|うどん|丼|ラーメン|カレー|弁当|ぜんざい|甘酒|おでん|販売|抽選|ステージ|ショー|ライブ|体験|コーナー|ブース|屋台|出店|キッチンカー|グルメ)/;
/** 場所らしい言葉（これがあれば上の言葉が入っていても場所とみる） */
export const PLACE_WORD_RE = /(駐車|パーキング|^P\s?\d|Ｐ|トイレ|乗り場|乗降|バス停|ロータリー|ターミナル|学校|校|大学|公園|園|グラウンド|グランド|広場|センター|ホール|会館|館|駅|役場|役所|庁舎|庁|署|運動場|球場|競技場|スタジアム|アリーナ|ドーム|体育|河川敷|河原|川|緑地|港|埠頭|ふ頭|岸壁|桟橋|海岸|海浜|浜|ビーチ|神社|寺|院|宮|社|城|道の駅|病院|丁目|番地|通り|沿い|側|口|跡|団地|工場|倉庫|市場|農協|ＪＡ|JA|銀行|郵便局|店|モール|スーパー|イオン|ホテル|旅館|プラザ|パーク|スクエア|ガーデン|ビル|タワー|エリア|ゾーン|地区|会場|町|村|里|台|丘|山|空き地|用地|敷地)/;
/** VIP・関係者用の駐車、チケット売り場、図の凡例の英語だけ（「Restroom」）。臨時駐車場・仮設トイレとして出すと来場者をまちがえさせる */
export const NOT_FOR_VISITORS = /(^VIP|関係者(専用|用|駐車)|チケット(販売所|売り?場)|^(restrooms?|toilets?|wc|parking)$)/i;
export const notPlaceName = (name: string) => NOT_PLACE_RE.test(name) && !PLACE_WORD_RE.test(name);
/** 場所らしい言葉が1つも無い名前（「由志園」のような固有の名前もあるので、これだけでは外さない。地図で見つからなかったときに外す） */
export const noPlaceWord = (name: string) => !PLACE_WORD_RE.test(name.normalize('NFKC'));
/** 補足は文の切れ目で短くする（途中で切れて「〜と」で終わらないように） */
function clip(s: string, n: number): string {
  const t = s.trim();
  if (t.length <= n) return t;
  const cut = t.slice(0, n);
  const i = Math.max(cut.lastIndexOf('。'), cut.lastIndexOf('、'), cut.lastIndexOf('／'));
  return i >= n * 0.4 ? cut.slice(0, i) : cut.slice(0, n - 1) + '…';
}

const KIND_LABEL: Record<Kind, string> = { toilet: '仮設トイレ', parking: '臨時駐車場', shuttle: 'シャトルバス乗り場' };
const GSI_SEARCH = process.env.GSI_SEARCH_URL || 'https://msearch.gsi.go.jp/address-search/AddressSearch';
const NOMINATIM = process.env.NOMINATIM_URL || 'https://nominatim.openstreetmap.org/search';
const UA = `EVENOW-bot/1.0 (+${process.env.NEXT_PUBLIC_SITE_URL || 'https://www.evenow.jp'}/about)`;
const norm = (s: string) => s.normalize('NFKC').replace(/[\s・()（）「」]/g, '').toLowerCase();

/**
 * 公式の臨時駐車場・仮設トイレを地図に置くのは、会場から1.5km以内だけ（運営者の判断 2026-12：
 * 2km離れた所に置かれていたのは、同じような名前の別の場所だった。離れた臨時駐車場は来場者の役にも立たない）。
 * それより遠い位置は「地図の位置は未確認」にもどす（一覧には公式の案内として残る）。シャトルバスの乗り場は駅など遠いことが多いので対象外。
 */
export const TEMP_MAX_M = 1500;
/**
 * ただし、シャトルバスのある大型イベント（花火大会・フェスなど）は、臨時駐車場から会場までシャトルバスで行くことが多く、
 * 駐車場が会場から遠いのが正しいので、10kmまで地図に置く（運営者の依頼 2026-12）。遠い位置は、地図データの同じ名前の駐車場か、
 * 施設名の検索で見つかったものだけ（名前の部分一致＝会場の近くで探す方法は3kmまで）。
 */
export const TEMP_WIDE_M = 10_000;
export async function tempReach(eventId: number): Promise<number> {
  const r = await one<{ wide: boolean }>(`SELECT (${BIG_EVENT_SQL} AND (btrim(e.shuttle_info) <> '' OR EXISTS (SELECT 1 FROM spots s JOIN spot_categories c ON c.id = s.category_id
      WHERE s.event_id = e.id AND s.source = 'official_temp' AND c.slug = 'shuttle'))) AS wide FROM events e WHERE e.id = $1`, [eventId]).catch(() => null);
  return r?.wide ? TEMP_WIDE_M : TEMP_MAX_M;
}
const tooFar = (kind: string, center: [number, number] | null, pos: [number, number] | null, maxM = TEMP_MAX_M) =>
  !!pos && !!center && kind !== 'shuttle' && distanceM(center, pos) > maxM;
/** 会場から遠すぎる位置に置かれた臨時駐車場・仮設トイレを「位置未確認」にもどす（会場の位置が直ったときにも効く） */
export async function unplaceFarTemps(eventId: number): Promise<number> {
  const maxM = await tempReach(eventId);
  const r = await q<{ id: number }>(`UPDATE spots s SET generic = 1, lat = 0, lng = 0, note = regexp_replace(s.note, '位置は[^・]*', '地図の位置は未確認')
    FROM events e, spot_categories c
    WHERE s.event_id = $1 AND e.id = s.event_id AND c.id = s.category_id AND s.source = $2 AND s.generic = 0 AND c.slug IN ('parking', 'toilet')
      AND (e.lat <> 0 OR e.lng <> 0)
      AND sqrt(power((s.lat - e.lat) * 111000, 2) + power((s.lng - e.lng) * 111000 * cos(radians(e.lat)), 2)) > $3
    RETURNING s.id`, [eventId, TEMP_SOURCE, maxM]);
  return r.length;
}

/** 名前（「○○小学校グラウンド」など）から位置を探す。会場から3km以内（シャトルバスのある大型イベントは maxM まで）で見つかったときだけ */
export async function locateByName(name: string, ev: { prefecture: string; city: string }, center: [number, number] | null, maxM = 3000): Promise<[number, number] | null> {
  const lim = Math.max(3000, maxM);
  if (!center || !(center[0] || center[1])) return null;
  // 日本武道館の「中道場棟」は本館の南東の別の建物（地図データに名前が無く、本館の真ん中に置かれていた・2026-12-27）
  if (/中道場/.test(name) && Math.abs(center[0] - 35.69336) < 0.004 && Math.abs(center[1] - 139.74987) < 0.004) return [35.692817, 139.75032];
  // 「第1駐車場」のような名前だけでは場所が分からないので、施設らしい名前のときだけ探す
  // 「開成小学校(P13)」「P1」などの番号・かっこ書きは外して探す
  const place = name.replace(/[（(][^）)]*[）)]/g, '').replace(/\bP\d+\b/gi, '')
    .replace(/(臨時|仮設|特設|無料|有料|第[0-9０-９一二三四五六七八九十]+)?(駐車場|トイレ|乗り場|乗降場|バス停)$/, '').trim();
  // 施設らしい名前（2026-12：公民館・スタジアム・道の駅・商業施設なども探す）
  // 施設の言葉が無くても、名前そのもの（「由志園」「なばなの里」など）に漢字・かなが入っていれば探す（2026-12：固有の名前の施設）。
  // ただし記号・番号だけ（「P1」「第3」）は探さない。見つかったものは会場から3km以内だけ使う（下で判定）
  const proper = place.length >= 3 && /[ぁ-んァ-ヶ一-龠]{2,}/.test(place) && !/^(第|臨時|仮設|無料|有料|特設)/.test(place);
  if (place.length < 2 || (!proper && !/(学校|小学校|中学校|高校|大学|公園|グラウンド|グランド|広場|センター|ホール|会館|公民館|体育館|武道館|駅|役場|役所|庁舎|運動場|球場|競技場|スタジアム|アリーナ|ドーム|河川敷|緑地|港|漁港|海岸|浜|神社|寺|道の駅|図書館|病院|モール|ショッピング|イオン|市場|キャンプ場|スキー場|ホテル|団地|跡地|工場|サービスエリア|パーキングエリア)/.test(place))) return null;
  // 書き方のちがいでも見つかるように、いくつかの形で探す（2026-12・0円）：
  // 「○○専門学校グラウンド」→「○○専門学校」（グラウンド・跡地などは地図に名前が無いことが多い）、「コミュニティー」→「コミュニティ」
  const base = place.replace(/(の)?(グラウンド|グランド|運動場|校庭|跡地|敷地|特設会場|周辺|付近|前|横|裏|内)$/, '').trim();
  const variants = [...new Set([place, base, base.replace(/ー(センター|ハウス|ホール)/, '$1')].filter((v) => v.length >= 2))].slice(0, 3);
  // まず会場の近く（3km以内）で、名前が部分的に合う場所を探す（運営者の依頼 2026-12・完全に同じ名前でなくてよい）
  // 「東京駅 丸の内南口」のような駅の名前は部分一致で探さない（近くの別の場所に置いてしまう・2026-12-26。近くの駅は先に findStopByName で見つかる）
  const station = /駅($|\s|.{0,6}口)/.test(place);
  const near = station ? null : await findNearbyByPartialName(center, place).catch(() => null);
  if (near) return near;
  const area = ev.city || ev.prefecture;
  for (const v of variants) {
    await new Promise((r) => setTimeout(r, 1100)); // Nominatim の利用ルール（1秒に1回まで）
    const res = await fetch(`${NOMINATIM}?format=jsonv2&countrycodes=jp&accept-language=ja&limit=5&q=${encodeURIComponent(`${v} ${area}`)}`,
      { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(8000), cache: 'no-store' }).catch(() => null);
    const hits = res?.ok ? ((await res.json().catch(() => [])) as { lat: string; lon: string }[]) : [];
    for (const h of hits) {
      const p: [number, number] = [Number(h.lat), Number(h.lon)];
      if (distanceM(center, p) <= lim) return p;
    }
  }
  // 地図データ（OpenStreetMap）に無いときは、国土地理院の地名検索（学校・公共施設の名前も入っている・0円）
  for (const v of variants.slice(0, 2)) {
    const res = await fetch(`${GSI_SEARCH}?q=${encodeURIComponent(`${ev.prefecture}${ev.city}${v}`)}`,
      { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(8000), cache: 'no-store' }).catch(() => null);
    const hits = res?.ok ? ((await res.json().catch(() => [])) as { geometry: { coordinates: [number, number] }; properties: { title: string } }[]) : [];
    // 名前がそのまま入っているものだけ（住所の一部だけが合ったものは使わない）
    const hit = hits.find((h) => norm(h.properties.title).includes(norm(v)) && distanceM(center, [h.geometry.coordinates[1], h.geometry.coordinates[0]]) <= lim);
    if (hit) return [hit.geometry.coordinates[1], hit.geometry.coordinates[0]];
  }
  return null;
}

const PLAIN_LABEL = { toilet: 'トイレ', parking: '駐車場', shuttle: 'シャトルバス乗り場' } as const;
/** 常設の施設を案内しているだけか（AI が temporary=false と答えた、または仮設・臨時の言葉が無い駅・公衆トイレ・道の駅のトイレ） */
export function isPermanent(it: TempItem, name = it.name): boolean {
  if (/仮設|臨時|特設|簡易|イベント/.test(name + it.note)) return false;
  return it.temporary === false || (it.kind === 'toilet' && /駅|公衆|道の駅/.test(name));
}

/** 取り込む（同じ名前のものは重ねない）。追加した件数を返す */
export async function saveTempItems(tq: Q, eventId: number, items: TempItem[], from: string): Promise<{ added: number; onMap: number }> {
  const ev = (await tq<{ prefecture: string; city: string; lat: number; lng: number }>('SELECT prefecture, city, lat, lng FROM events WHERE id = $1', [eventId]))[0];
  if (!ev) return { added: 0, onMap: 0 };
  const cats = new Map((await tq<{ id: number; slug: string }>("SELECT id, slug FROM spot_categories WHERE slug IN ('toilet', 'parking', 'shuttle')")).map((c) => [c.slug, c.id]));
  const have = new Set((await tq<{ ext_id: string }>('SELECT ext_id FROM spots WHERE event_id = $1 AND source = $2', [eventId, TEMP_SOURCE])).map((r) => r.ext_id));
  const reach = await tempReach(eventId);
  const center: [number, number] | null = ev.lat || ev.lng ? [ev.lat, ev.lng] : null;
  let added = 0, onMap = 0;
  const t0 = Date.now();
  for (let [i, it] of items.slice(0, 20).entries()) {
    it = { ...it, note: cleanNote(it.note) }; // 「仮設の記載なし」など読み取りの説明は入れない（2026-12）
    const catId = cats.get(it.kind);
    const name = it.name.trim().slice(0, 60);
    if (!catId || name.length < 2) continue;
    if (it.kind === 'parking' && /タクシー/.test(name)) continue; // タクシー乗り場は駐車場ではない
    if (NOT_FOR_VISITORS.test(name.normalize('NFKC').trim())) continue; // 来場者向けではないもの・図の凡例だけ（2026-12-26）
    if (it.kind !== 'shuttle' && notPlaceName(name)) continue; // 料理・催しの名前は場所ではない
    const ext = `temp:${it.kind}:${norm(name)}`;
    // 常設のもの（駅・公衆トイレなどを案内しているだけ）はオレンジの臨時・仮設にしない（運営者の指摘 2026-12：「鎌倉駅 トイレ（東口）」が仮設になっていた）
    if (!/常設/.test(it.note) && isPermanent(it, name)) it = { ...it, note: it.note ? `常設・${it.note}` : '常設' };
    // すでにあるものは、読み直したときに出典と確認した日だけ新しくする
    if (have.has(ext)) {
      // 出典は、取り込んだときと同じ種類（ガイドマップ／公式サイトの本文）のときだけ入れ替える（「ガイドマップ」のリンクが地図の無いページになるのを防ぐ・2026-12）
      await tq(`UPDATE spots SET src_at = $2, src_url = CASE WHEN $1 <> '' AND (note LIKE '%ガイドマップ%') = $5::boolean THEN $1 ELSE src_url END WHERE event_id = $3 AND ext_id = $4`,
        [it.src ?? '', Date.now(), eventId, ext, from === 'ガイドマップ' ? 'true' : 'false']);
      if (/常設/.test(it.note)) await tq("UPDATE spots SET note = regexp_replace(note, '^[^（]*（', $1 || '（常設・') WHERE event_id = $2 AND ext_id = $3 AND note NOT LIKE '%常設%'", [PLAIN_LABEL[it.kind], eventId, ext]);
      continue;
    }
    have.add(ext);
    let tried = false;
    const pos0 = (it.kind !== 'shuttle' && center ? await findFacilityByName(center, name, it.kind, Math.max(3000, reach)).catch(() => null) : null)
      ?? (it.kind === 'shuttle' && center ? await findStopByName(center, name).catch(() => null) : null)
      ?? ((tried = !!center && Date.now() - t0 < 25_000) ? await locateByName(name, ev, center, reach).catch(() => null) : null); // 時間がかかりすぎないよう25秒まで（残りは定期実行で探し直す）
    const pos = tooFar(it.kind, center, pos0, reach) ? null : pos0; // 会場から1.5km（シャトルのある大型は10km）より遠い位置は使わない（別の同じような名前の場所のことが多い）
    // 場所らしい言葉が無く、地図でも見つからない名前は、場所ではないとみて入れない（「カニ汁」のような読みまちがいを防ぐ・2026-12）
    if (!pos && tried && it.kind !== 'shuttle' && noPlaceWord(name)) continue;
    // シャトルバスは運行の間隔・時間・料金・行き先まで残す（長め）。ほかは短く
    // 公式が案内する常設の駐車場・トイレは「臨時」と書かない（オレンジの臨時にしない）
    const label = /常設/.test(it.note) ? PLAIN_LABEL[it.kind] : KIND_LABEL[it.kind];
    const note = [`${label}（公式・${from}）`, clip(it.note, it.kind === 'shuttle' ? 110 : 60), pos ? '位置は名前からの目安' : '地図の位置は未確認'].filter(Boolean).join('・');
    await tq(`INSERT INTO spots (event_id, category_id, name, note, lat, lng, sort, generic, source, ext_id, src_url, src_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [eventId, catId, name, note.slice(0, it.kind === 'shuttle' ? 200 : 140), pos?.[0] ?? 0, pos?.[1] ?? 0, -50 + i, pos ? 0 : 1, TEMP_SOURCE, ext, it.src ?? '', Date.now()]);
    added++;
    if (pos) onMap++;
  }
  return { added, onMap };
}

const SCHEMA = {
  type: 'object', additionalProperties: false, required: ['items', 'notice', 'notice_src'],
  properties: {
    notice: { type: 'string' },
    notice_src: { type: 'string' },
    items: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false, required: ['kind', 'name', 'note', 'is_place', 'temporary', 'src'],
        properties: { kind: { type: 'string', enum: ['toilet', 'parking', 'shuttle'] }, name: { type: 'string' }, note: { type: 'string' }, is_place: { type: 'boolean' }, temporary: { type: 'boolean' }, src: { type: 'string' } },
      },
    },
  },
};
const SYSTEM = `あなたはイベントの公式ページから、イベントのために用意される「仮設トイレ」「臨時駐車場」「シャトルバス（臨時バス）の乗り場」を抜き出す係です。
- 本文に、そのイベントのために用意されると書かれていて、場所の名前があるものだけ（例：「臨時駐車場：○○小学校グラウンド」「仮設トイレ：西4丁目」「シャトルバス乗り場：○○駅東口」）。
- name は場所の名前（例：「○○小学校グラウンド」「西4丁目 仮設トイレ」「○○駅東口」）。kind は toilet / parking / shuttle。
- is_place は、name が地図で行ける場所（施設・土地・通り・区画など）の名前なら true。料理・商品・催し・団体・人・時間・注意書きなど場所でないものは false（迷ったら false）。
- name は必ず場所（施設・土地・通りなど）の名前。屋台の料理・商品・催しの名前（「カニ汁」「ステージ」など）は場所ではないので入れない。
- note は台数・料金・使える時間など書かれている補足だけを40字以内で（無ければ空文字）。読み取りの説明・疑問・本文の引用は書かない（「仮設の記載なし」「料金は不明」のように、書かれていないことは書かない）。開催日と合わない日付の案内（別の日のもの）は入れない。
- シャトルバス（shuttle）の note は、書かれていれば次の順で：「行き先：○○／運行：9:00〜21:00・約10分おき／所要：約15分／料金：大人300円」（運行の間隔・始発と最終・所要時間・料金・行き先。書かれていない項目は入れない。数字を推測しない）。乗り場が複数あれば、乗り場ごとに1件ずつ。
- シャトルバス・臨時バスの乗り場の name は、地図で探せる具体的な名前にする（「○○駅東口」「○○駅 3番のりば」「○○バス停」など）。本文に「江ノ電バス 乗り場」のようにバス会社の名前しか無いときは、本文のどこかに駅名・出口・のりば番号・バス停名が書かれていればそれを name に入れ、バス会社の名前は note の先頭に書く。
- temporary は、そのイベントのために臨時に設けるもの（仮設トイレ・臨時駐車場・臨時の乗り場）なら true。駅・公園・公衆トイレ・ふだんからある駐車場など、いつもある施設を案内しているだけなら false（トイレの地図に駅のトイレが載っているだけ、など）。
- 公式が来場者に案内している常設の駐車場（「お車の方は○○駐車場をご利用ください」）も入れてよい。その場合 note に「常設」と書く。臨時・仮設のものは name か note に「臨時」「仮設」の言葉を残す。
- src は、その場所が書かれていたページの URL（本文の【】の中の URL、または PDF の URL）をそのまま1つ。
- 場所の名前が無いもの（「臨時駐車場あり」だけ）、別のイベント・別の年のものは入れない。推測しない。無ければ items は空配列。
- notice は、今年のこのイベントについて、来場者が行く前に知らないと困る「大事なお知らせ」を、大事な順に最大3つ。1つ35字以内の短い自分の言葉で書き、「／」で区切る（例：「荒天のため中止」「12/31の開門が23時に変更」「会場に駐車場はありません／12/24・25は時間を区切った入場（2時間制）」「入場は事前予約制／当日券はありません」）。
  入れるもの：中止・延期、時間や会場の変更、駐車場の閉鎖・利用不可・満車で入れないこと、会場に駐車場が無いこと、車での来場ができないこと、交通規制の変更、入場制限・時間を区切った入場・整理券、事前予約や前売り券が必要なこと・完売、いつもとちがう休業日や終了時刻、持ち込み・ペット・ベビーカーなど入れない条件。日にちが決まっているものは日にちも書く。
  入れないもの：ふだんの案内（「公共交通機関でお越しください」「混雑が予想されます」など）、出演者・催しの内容・グッズの宣伝、すでに終わった日のこと、去年のお知らせ、ほかのイベントのお知らせ。本文をそのまま写さない。推測しない。無ければ空文字。
- notice_src は、そのお知らせが書かれていたページの URL（本文の【】の中の URL、または PDF の URL）。notice が空なら空文字。`;

/** グッズ売り場の列を出すイベントだけ、同じ読み取りのついでに売り場の名前と販売時間も拾う（AI の呼び出しは増やさない・2026-12-28） */
const GOODS_SCHEMA = { ...SCHEMA, required: [...SCHEMA.required, 'goods_shops', 'goods_time', 'goods_src'], properties: { ...SCHEMA.properties, goods_shops: { type: 'array', items: { type: 'string' } }, goods_time: { type: 'string' }, goods_src: { type: 'string' } } };
const GOODS_SYSTEM = `
- goods_shops は、今年のこのイベントの会場で、公式グッズを売る場所の名前（例：「北西階段下・特設テント」「2階 ロビー」）。本文に書かれているものだけ・1つ24字以内・最大5つ・会場名は付けない。飲食の売店・通信販売・ほかの会場・去年のものは入れない。推測しない。無ければ空配列。
- goods_time は、そのグッズの会場での販売時間（例：「14:00〜販売予定」）。書かれている時刻だけ・30字以内。日によってちがう、分からない、無いときは空文字。
- goods_src は、グッズの案内が書かれていたページの URL。無ければ空文字。`;
const GOODS_WORDS = /(グッズ|物販|GOODS)/i;

let client: Anthropic | null = null;
const READ_VER = 'notice2';

/**
 * 公式サイトから仮設トイレ・臨時駐車場・乗り場を読み取って取り込む。
 * ガイドマップや案内は開催の1〜2週間前に出ることが多いので、開催2週間前からは2日に1回、それ以外は7日に1回まで。
 */
/** 位置がまだ分からない公式の案内（一覧のみ）を、地図データの名前で探し直す（費用0円・毎回） */
export async function relocateTempItems(eventId: number): Promise<number> {
  const ev = await one<{ lat: number; lng: number; prefecture: string; city: string }>('SELECT lat, lng, prefecture, city FROM events WHERE id = $1', [eventId]);
  if (!ev || !(ev.lat || ev.lng)) return 0;
  const rows = await q<{ id: number; name: string; note: string; slug: string }>(`SELECT s.id, s.name, s.note, c.slug FROM spots s JOIN spot_categories c ON c.id = s.category_id
    WHERE s.event_id = $1 AND s.source = $2 AND s.generic = 1 AND c.slug IN ('toilet', 'parking', 'shuttle')`, [eventId, TEMP_SOURCE]);
  // 位置の分かっている公式の臨時駐車場（乗り場と同じ名前なら、そこに置く）
  const lots = await q<{ name: string; lat: number; lng: number }>(`SELECT s.name, s.lat, s.lng FROM spots s JOIN spot_categories c ON c.id = s.category_id
    WHERE s.event_id = $1 AND s.source = $2 AND s.generic = 0 AND c.slug = 'parking'`, [eventId, TEMP_SOURCE]);
  let n = 0, asked = 0;
  const t0 = Date.now();
  await unplaceFarTemps(eventId).catch(() => 0);
  const reach = await tempReach(eventId);
  for (const r of rows) {
    // ①地図データ（OpenStreetMap の抜き出し）で同じ名前のトイレ・駐車場 ②無ければ施設の名前（学校・公園・駅など）から探す
    // （Nominatim の負担を抑えて1回3件まで・0円。2026-12：臨時駐車場・仮設トイレも②で探す）
    // シャトルバスの乗り場：①同じ名前の臨時駐車場（駐車場から出るシャトルが多い）②地図データの駅・バス停（運営者の依頼・2026-12・0円）
    const lot = r.slug === 'shuttle' ? sameNameLot(r.name, lots) : null;
    const stop = r.slug === 'shuttle' && !lot ? await findStopByName([ev.lat, ev.lng], r.name).catch(() => null) : null;
    const osm = r.slug === 'shuttle' ? null : await findFacilityByName([ev.lat, ev.lng], r.name, r.slug as 'toilet' | 'parking', Math.max(3000, reach)).catch(() => null);
    const ask = !lot && !stop && !osm && asked < 6 && Date.now() - t0 < 20_000;
    const pos0 = lot ?? stop ?? osm ?? (ask ? (asked++, await locateByName(r.name, ev, [ev.lat, ev.lng], reach).catch(() => null)) : null);
    const pos = tooFar(r.slug, [ev.lat, ev.lng], pos0, reach) ? null : pos0;
    if (!pos) {
      // 場所らしい言葉が無く、地図でも見つからないものは、場所ではないとみて外す（来場者の投稿があるものは残す・2026-12）
      if (ask && r.slug !== 'shuttle' && (notPlaceName(r.name) || noPlaceWord(r.name)))
        await q('DELETE FROM spots s WHERE s.id = $1 AND NOT EXISTS (SELECT 1 FROM reports x WHERE x.spot_id = s.id)', [r.id]);
      continue;
    }
    const how = lot ? '位置は同じ名前の臨時駐車場' : stop ? '位置は駅・バス停の名前からの目安' : osm ? '位置は地図データの同じ名前の施設' : '位置は名前からの目安';
    await q('UPDATE spots SET lat = $1, lng = $2, generic = 0, note = $3 WHERE id = $4', [pos[0], pos[1], r.note.replace('地図の位置は未確認', how), r.id]);
    n++;
  }
  return n;
}

export async function importTempFacilities(eventId: number): Promise<string> {
  const ev = await one<{ name: string; official_url: string; source_url: string; start_date: string; end_date: string; temp_at: number; temp_hash: string; final_day: string; genre_slug: string; venue_name: string; goods_on: number; goods_shops: string; goods_manual: number; notice_keep: string }>(
    `SELECT e.name, e.official_url, e.source_url, e.start_date, e.end_date, e.temp_at, e.temp_hash, e.final_day, g.slug AS genre_slug, e.venue_name, e.goods_on, e.goods_shops, e.goods_manual, e.notice_keep
     FROM events e JOIN genres g ON g.id = e.genre_id WHERE e.id = $1`, [eventId]);
  if (!ev || !extractorReady()) return '';
  // 調べるのは「集めたとき」と「開催の前日」だけ
  if (!tempDue(ev.start_date, Number(ev.temp_at), todayJST(), ev.final_day, ev.end_date)) return '';
  const { budgetYen } = await discoverSettings();
  if ((await monthSpend()) + 8 > budgetYen) return '';
  await q('UPDATE events SET temp_at = $1 WHERE id = $2', [Date.now(), eventId]);
  const { items, hash, same, notice, goods } = await readTempItems(ev.name, [ev.official_url, ev.source_url], [], ev.temp_hash, !ev.goods_manual && hasGoods(ev));
  if (hash) await q('UPDATE events SET temp_hash = $1 WHERE id = $2', [hash, eventId]);
  if (same) return '公式サイトの臨時・仮設の案内：前と同じ内容（読み直しはしていません）';
  // 公式の大事なお知らせ（運営者の依頼 2026-12）：読んだときに無くなっていれば消す。公式サイトを読んだときだけ（Web 検索のページでは書き換えない）
  // 手で確かめたお知らせ（notice_keep）は消さず、読んだもののうしろに残す
  if (notice && ev.notice_keep) notice.text = [...new Set([...noticeItems(notice.text), ...noticeItems(ev.notice_keep)])].slice(0, 3).join('／');
  if (notice) await q('UPDATE events SET notice = $1, notice_src = $2, notice_at = $3 WHERE id = $4', [notice.text, notice.src, notice.text ? Date.now() : 0, eventId]);
  // 見つからなかった項目は、もう入っているものを残す（公式サイトのトップに無くても、グッズの案内のページで確かめたものがあるため・2027-01-01）
  if (goods && (goods.shops || goods.time)) await q("UPDATE events SET goods_shops = COALESCE(NULLIF($1, ''), goods_shops), goods_note = COALESCE(NULLIF($2, ''), goods_note), goods_src = COALESCE(NULLIF($3, ''), goods_src) WHERE id = $4 AND goods_manual = 0", [goods.shops, goods.time, goods.src, eventId]);
  if (!items.length) return notice?.text ? `公式のお知らせ：${notice.text}` : '';
  const r = await saveTempItems(q, eventId, items, '公式サイト');
  return r.added ? `公式サイトから 仮設トイレ・臨時駐車場など ${r.added}件 を追加しました（地図に${r.onMap}件・一覧のみ${r.added - r.onMap}件）` : '';
}

/** ページ（とそこにリンクされたPDF）を robots.txt を守って読み、仮設トイレ・臨時駐車場・乗り場を抜き出す（保存はしない） */
async function readTempItems(name: string, urls: string[], directPdfs: string[] = [], prevHash = '', wantGoods = false): Promise<{ items: TempItem[]; hash: string; same: boolean; notice?: { text: string; src: string }; goods?: { shops: string; time: string; src: string } }> {
  const got0 = urls.length ? await gatherOfficialTexts(urls) : { texts: [] as string[], pdfs: [] as string[] };
  const texts = got0.texts, pdfs = [...directPdfs, ...got0.pdfs];
  if (!texts.length && !directPdfs.length) return { items: [], hash: '', same: false };
  // 公式サイトにリンクされたアクセス・会場案内などのPDF（最大2つ・各4MBまで）も一緒に読む。メモリ上で読むだけで保存しない
  const docs: { type: 'document'; source: { type: 'base64'; media_type: 'application/pdf'; data: string } }[] = [];
  const docUrls: string[] = [];
  for (const u of pdfs.slice(0, 3)) {
    if (docs.length >= 2) break;
    const f = await fetchBinary(u, 4_000_000).catch(() => null);
    if (f && f.data.length > 5 && f.data.toString('ascii', 0, 5) === '%PDF-') { docs.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: f.data.toString('base64') } }); docUrls.push(u); }
  }
  // 中身の指紋（ページの文章＋PDF）。前と同じなら AI に読ませない（費用0円）
  const h = createHash('sha256');
  h.update(wantGoods ? `${READ_VER}+goods` : READ_VER); // お知らせの範囲を広げたので、同じページでも次の予定の日に1回だけ読み直す（2026-12）
  for (const t of texts) h.update(t);
  for (const d of docs) h.update(d.source.data);
  const hash = h.digest('hex').slice(0, 32);
  if (prevHash && hash === prevHash) return { items: [], hash, same: true };
  // 臨時・駐車場・トイレ・バス・交通規制の言葉が1つも無ければ、AI には読ませない（0円。PDF はリンクの言葉で選んでいるので読む）
  if (!docs.length && !texts.some((t) => TEMP_WORDS.test(t) || (wantGoods && GOODS_WORDS.test(t)))) return { items: [], hash, same: false };
  client ??= new Anthropic();
  const res = await client.beta.messages.create({
    model: collectModel(), max_tokens: 2000,
    system: [{ type: 'text', text: wantGoods ? SYSTEM + GOODS_SYSTEM : SYSTEM, cache_control: { type: 'ephemeral' } }],
    messages: [{ role: 'user', content: [...docs, { type: 'text', text: `イベント名：${name}${docs.length ? `\n（上のPDF${docs.length}つは公式サイトにリンクされていた案内です。同じ基準で読んでください。PDFの URL は順に ${docUrls.map((u, i) => `PDF${i + 1}：${u}`).join('、')}）` : ''}\n\n${texts.join('\n\n').slice(0, 20_000)}` }] }],
    output_config: { effort: 'low', format: { type: 'json_schema', schema: (wantGoods ? GOODS_SCHEMA : SCHEMA) as unknown as Record<string, unknown> } },
  } as Anthropic.Beta.Messages.MessageCreateParamsNonStreaming);
  const input = res.usage.input_tokens + (res.usage.cache_read_input_tokens ?? 0) + (res.usage.cache_creation_input_tokens ?? 0);
  await addSpend(costYen({ searches: 0, input, output: res.usage.output_tokens }));
  if (res.stop_reason === 'refusal') return { items: [], hash, same: false };
  const got = JSON.parse(res.content.map((b) => (b.type === 'text' ? b.text : '')).join('')) as { items?: TempItem[]; notice?: string; notice_src?: string; goods_shops?: string[]; goods_time?: string; goods_src?: string };
  // 出典の URL は、実際に読んだページ・PDF のどれかだけ（AI が作った URL は使わない。合わなければ最初に読んだページ）
  const readUrls = [...texts.map((t) => t.match(/^【(https?:[^】]+)】/)?.[1] ?? '').filter(Boolean), ...docUrls];
  const fix = (u?: string) => (u && readUrls.includes(u.trim()) ? u.trim() : readUrls[0] ?? '');
  const noticeText = cleanNotice(got.notice ?? '');
  const notice = { text: noticeText, src: noticeText ? fix(got.notice_src) : '' };
  const shops = goodsShops((got.goods_shops ?? []).join('／')).join('／'), time = (got.goods_time ?? '').trim();
  const goods = wantGoods ? { shops, time: time.length <= 40 && /\d/.test(time) ? time : '', src: shops || time ? fix(got.goods_src) : '' } : undefined;
  return { items: (got.items ?? []).filter((x) => x && x.name?.trim() && x.is_place !== false).map((x) => ({ ...x, src: fix(x.src) })), hash, same: false, notice, goods }; // AI が「場所ではない」としたものは入れない
}

/**
 * 公式サイトに臨時・仮設の案内が見つからないとき：AI の Web 検索で、主催者・自治体・観光協会・交通事業者のページを探して読む。
 * 検索で使うのは URL だけで、中身はイベナウが robots.txt を守って取得し、上と同じ基準で読む（まとめ・ポータル・SNS は除外）。
 * 開催2週間前から・まだ臨時の情報が1件も無いイベントだけ・同じイベントは7日に1回まで。費用は1件約3〜5円（月の上限金額の中）。
 */
/** 臨時・仮設の Web 検索だけの月の上限（円）。全体の上限金額の内側 */
export const TEMP_SEARCH_BUDGET_YEN = 1500;
/** 大きいイベントか（SQL・events を e として） */
export const BIG_EVENT_SQL = `(e.police = 1 OR e.special = 1 OR EXISTS (SELECT 1 FROM portal_events pe WHERE pe.official_url <> '' AND pe.official_url = e.official_url AND pe.size = '大'))`;
/** 臨時の案内がありそうなページの言葉（無ければ AI に読ませない） */
const TEMP_WORDS = /(臨時|仮設|駐車場|パーキング|トイレ|シャトル|臨時バス|乗り場|交通規制|通行止め|パーク(＆|&|アンド)ライド|中止|延期|変更|入場制限|入れ替え制|入替制|時間制|整理券|事前予約|要予約|前売|当日券|完売|売り切れ)/;
/** 臨時駐車場などを Web 検索で探す範囲：開催60日以内（集めたらすぐ調べる・運営者の判断 2026-11） */
export const TEMP_SEARCH_DAYS = 60;

export async function searchTempFacilities(eventId: number): Promise<string> {
  const ev = await one<{ name: string; venue_name: string; genre_slug: string; prefecture: string; city: string; start_date: string; end_date: string; official_url: string; source_url: string; temp_search_at: number; big: boolean; final_day: string }>(
    `SELECT name, venue_name, (SELECT slug FROM genres WHERE id = e.genre_id) AS genre_slug, prefecture, city, start_date, end_date, official_url, source_url, temp_search_at, final_day, ${BIG_EVENT_SQL} AS big FROM events e WHERE id = $1`, [eventId]);
  if (!ev || !extractorReady()) return '';
  // いちばん高い作業（1回 約5円）なので、大きいイベント（警察の交通規制・特別・名簿で「大」）だけ（運営者の判断・2026-11：大型イベントの情報を厚く）。
  // 初詣・年越し（期間が12/31〜1/3に重なるもの）も（運営者の判断 2026-12：初詣に向けてページを厚く）
  const newYear = newYearChecks(ev.start_date, ev.end_date).length > 0;
  if (!ev.big && !newYear) return '';
  if (hallPage(ev)) return ''; // 会場の中だけのページ（ライブ・試合）は駐車場を出さないので探さない（2026-12-28・約5円の節約）
  const today = todayJST();
  if (ev.end_date < today || ev.start_date > addDays(today, TEMP_SEARCH_DAYS)) return '';
  if (!tempDue(ev.start_date, Number(ev.temp_search_at), today, ev.final_day, ev.end_date)) return '';
  const final = searchAgainWindow(ev.start_date, ev.end_date, today, ev.final_day);
  const [{ n }] = await q<{ n: number }>('SELECT COUNT(*)::int AS n FROM spots WHERE event_id = $1 AND source = $2', [eventId, TEMP_SOURCE]);
  if (n > 0 && !final) return ''; // 前日・当日は、すでにあっても追加・変更を探す
  const { budgetYen } = await discoverSettings();
  if ((await monthSpend()) + 10 > budgetYen) return '';
  // この機能だけの月の上限（自動収集の分を食いつぶさないように）
  const subKey = `temp_search_spend_${today.slice(0, 7)}`;
  if ((Number(await getSetting(subKey, '0')) || 0) + 10 > TEMP_SEARCH_BUDGET_YEN) return '';
  await q('UPDATE events SET temp_search_at = $1 WHERE id = $2', [Date.now(), eventId]);
  client ??= new Anthropic();
  const year = ev.start_date.slice(0, 4);
  const params = {
    model: collectModel(), max_tokens: 1500,
    tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: final ? 3 : 2, blocked_domains: BLOCKED_DOMAINS, user_location: { type: 'approximate', country: 'JP', timezone: 'Asia/Tokyo' } }],
    messages: [{ role: 'user', content: `「${ev.name}」（${ev.prefecture}${ev.city}・${year}年${ev.start_date.slice(5).replace('-', '月')}日〜）の、臨時駐車場・仮設トイレ・シャトルバス乗り場・交通規制の案内が載っているページを探してください。
- 使ってよいのは、主催者・実行委員会・自治体（市役所・町役場・県）・観光協会・警察・バスや鉄道会社のページだけ。まとめサイト・ポータル・ブログ・SNS・ニュースは使わない。
- ${year}年の開催の案内だけ（過去の年のものは除く）。PDFでもよい。
- 最大3件。見つからなければ「なし」とだけ答える。
最後に1行に1件ずつ URL だけを書いてください（説明は不要）。` }],
  } as Anthropic.MessageCreateParamsNonStreaming;
  const messages = [...params.messages];
  const usage = { input: 0, output: 0, searches: 0 };
  let res: Anthropic.Message | null = null;
  for (let i = 0; i < 2; i++) {
    res = await client.messages.create({ ...params, messages });
    usage.input += res.usage.input_tokens + (res.usage.cache_read_input_tokens ?? 0);
    usage.output += res.usage.output_tokens;
    usage.searches += (res.usage as { server_tool_use?: { web_search_requests?: number } }).server_tool_use?.web_search_requests ?? 0;
    if (res.stop_reason !== 'pause_turn') break;
    messages.push({ role: 'assistant', content: res.content });
  }
  await addSpend(costYen(usage));
  let spent = costYen(usage);
  const known = new Set([ev.official_url, ev.source_url].filter(Boolean));
  const urls = (res ? parseUrls(res.content) : []).filter((u) => !known.has(u)).slice(0, 3);
  if (!urls.length) { await setSetting(subKey, String((Number(await getSetting(subKey, '0')) || 0) + spent)); return ''; }
  // PDF へのリンクそのものが答えのときは、ページとしてではなく PDF として読む
  const pages = urls.filter((u) => !/\.pdf(\?|$)/i.test(u));
  const before = await monthSpend();
  const { items } = await readTempItems(ev.name, pages, urls.filter((u) => /\.pdf(\?|$)/i.test(u)));
  spent += Math.max(0, (await monthSpend()) - before);
  await setSetting(subKey, String((Number(await getSetting(subKey, '0')) || 0) + spent));
  if (!items.length) return '';
  const r = await saveTempItems(q, eventId, items, '自治体・主催者のページ');
  return r.added ? `Web検索で見つけた公式・自治体のページから 仮設トイレ・臨時駐車場など ${r.added}件 を追加しました（地図に${r.onMap}件・一覧のみ${r.added - r.onMap}件）` : '';
}

/** 乗り場の名前と同じ名前の臨時駐車場（「○○臨時駐車場（シャトルバス乗り場）」と「○○臨時駐車場」など） */
function sameNameLot(name: string, lots: { name: string; lat: number; lng: number }[]): [number, number] | null {
  const core = (s: string) => s.normalize('NFKC').replace(/[\s・()（）「」]/g, '')
    .replace(/(シャトルバス|シャトル|臨時バス|バス)?(乗り場|のりば|乗車場|乗降場|発着場)/g, '').replace(/(臨時|特設|無料|第?[0-9０-９一二三四五六七八九十]+)?駐車場/g, '').replace(/^(臨時|特設|無料)/, '');
  const w = core(name);
  if (w.length < 3) return null;
  const hit = lots.find((l) => { const c = core(l.name); return c.length >= 3 && (c === w || c.includes(w) || w.includes(c)); });
  return hit ? [hit.lat, hit.lng] : null;
}
