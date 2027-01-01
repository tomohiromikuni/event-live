import 'server-only';
import { BIG_EVENT_SQL } from '../tempFacilities';
import { one, q, tx, type Q } from '../db';
import { todayJST } from '../dates';
import { sameAct } from '../goods';
import { finalDayOf } from '../tempSchedule';
import { isLongRun } from '../priority';
import { PREFECTURES } from '../prefectures';
import { enableSimpleMode } from '../simple';
import type { Extracted } from './extract';
import { getSetting } from './run';
import { withVenueName } from '../eventName';
import { cleanTag, OFFICIAL_TAG } from '../hashtags';

/**
 * 候補からイベントを作る（手動の承認・自動公開で共通）。
 * 公式マイマップが無ければ「かんたん表示」（カードだけ）にしておき、あとで会場マップを自動作成する。
 */
export async function createEventFromCandidate(
  c: { id: number; source_url: string; d: Extracted & { map_links?: string[] } },
  o: { name: string; start: string; end: string; pref: string; publish: boolean; auto?: boolean },
): Promise<number> {
  const d = c.d;
  const genre = await one<{ id: number }>('SELECT id FROM genres WHERE slug = $1', [d.genre]) ?? await one<{ id: number }>("SELECT id FROM genres WHERE slug = 'other'");
  const now = Date.now();
  const v = (x: string | null | undefined) => x ?? '';
  // 公式ハッシュタグがあれば、X の会話・共有ではそれを使う（同じタグに来場者・主催者の投稿が集まるように）
  const officialTag = d.official_hashtag ? cleanTag(d.official_hashtag) : null;
  const hashtags = officialTag && officialTag !== OFFICIAL_TAG ? officialTag : '';
  return tx(async (tq: Q) => {
    const [{ id }] = await tq<{ id: number }>(`INSERT INTO events (slug, name, genre_id, prefecture, city, venue_name, address, start_date, end_date, time_text,
        summary, organizer, official_url, access, nearest_station, traffic_info, parking_info, ticket_info, status,
        source_url, source_checked_at, published, is_sample, created_at, updated_at, shuttle_info, toilet_info, food_info, auto_published, hashtags)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,0,$23,$23,$24,$25,$26,$27,$28) RETURNING id`,
      [`ev-${now.toString(36)}${Math.random().toString(36).slice(2, 5)}`, withVenueName(o.name, d.venue_name).slice(0, 120), genre!.id, o.pref, v(d.city), v(d.venue_name), v(d.address), o.start, o.end, v(d.time_text),
        v(d.summary), v(d.organizer), v(d.official_url), v(d.access), v(d.nearest_station), v(d.traffic_info), v(d.parking_info), v(d.ticket_info),
        d.status === 'canceled' || d.status === 'postponed' ? d.status : 'scheduled', c.source_url, todayJST(), o.publish ? 1 : 0, now,
        v(d.shuttle_info), v(d.toilet_info), v(d.food_info), o.auto ? 1 : 0, hashtags]);
    await tq("UPDATE event_candidates SET status = $1, event_id = $2, updated_at = $3 WHERE id = $4", [o.auto ? 'auto' : 'approved', id, now, c.id]);
    if (!d.map_links?.length) await enableSimpleMode(tq, id);
    return id;
  });
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * 自動公開してよいか（運営者の方針：非公式サイトなので承認を待たずに公開する。ただし読み間違いを公開しないための最低限の条件）。
 * 満たさないものは今までどおり「収集した候補」に残り、管理画面で確認できる。
 */
/** 展示・講座・式典など、当日の駐車場・トイレの混雑を共有する場面になりにくいイベント（名前で判定） */
/**
 * 小さな地域の行事（運営者の判断・2026-11：小規模な自治体・地域の催しは拾わない）。
 * 町内会・自治会・公民館・学校・保育園などの行事は、駐車場・トイレの混雑を共有するほど人が集まらないため、候補にも公開にもしない。
 */
export const SMALL_LOCAL_RE = /(町内会|自治会|子ども会|子供会|こども会|公民館|老人会|婦人会|PTA|保育園|保育所|幼稚園|こども園|小学校|中学校|高等学校|運動会|学芸会|文化祭|町民|村民|集落|地区の)/;
/** 掲載しない種類か（混雑の可能性が低い種類・小さな地域の行事） */
/**
 * 混まないイベントか（運営者の判断 2026-12：混まないものは出さなくてよい）。AI が「混まない」とはっきり判断したものだけ。
 * ただし、臨時駐車場・シャトルバス・交通規制の案内があるもの、花火・初詣・年越しなど人が集まる名前のものは残す（大事なものを落とさない）。
 */
export function notCrowded(e: { crowd?: string; name: string; parking_info: string | null; shuttle_info: string | null; traffic_info: string | null }): boolean {
  if (e.crowd !== 'low') return false;
  if (e.shuttle_info || e.traffic_info || /臨時/.test(e.parking_info ?? '')) return false;
  return !/花火|初詣|初日の出|カウントダウン|年越し|除夜|えびす|雪まつり|フェス/.test(e.name);
}
export const notTarget = (name: string, venue?: string | null) => NOT_CROWD_RE.test(name) || SMALL_LOCAL_RE.test(name) || quietRite(name) || indoorConcert(name, venue);
// 「ニコニコ超会議」は会議ではなく大きな催しなので残す（2026-12-26）
export const NOT_CROWD_RE = /(写真展|展覧会|美術展|企画展|特別展|作品展|展示会|講演会|講演|セミナー|シンポジウム|フォーラム|説明会|講座|教室|ワークショップ|研修|式典|出初式|表彰式|入学式|卒業式|(?<!超)会議|募集|公募|審査会|学級|いけばな|生け花|華道|盆栽|大売出し|大売り出し|大感謝祭|感謝デー|感謝祭|バスツアー|HADO|ブライダル|交流会|奉告祭|安全祈願祭)/;
// 参列者の少ない神事・法要（運営者の判断 2026-12：年末年始の掲載に混ざっていた）。初詣・十日えびす・例大祭・除夜の鐘など人の集まるものは残す
const QUIET_RITE_RE = /(遙拝|遥拝|元始祭|昭和天皇祭|大祓|坐禅|座禅|祈祷|祈禱)/;
const CROWD_RITE_RE = /(初詣|初詣で|十日|えびす|戎|ゑびす|恵比須|例大祭|除夜|初日の出|カウントダウン|COUNTDOWN)/i;
export const quietRite = (name: string) => QUIET_RITE_RE.test(name) && !CROWD_RITE_RE.test(name);
// 屋内のドーム・アリーナの公演（運営者の判断 2026-12：駐車場・トイレの混雑の共有に向かない）。年末のカウントダウンライブは残す
const INDOOR_RE = /((DOME|ARENA)\s*(TOUR|LIVE)|ドーム\s*(ツアー|公演|ライブ)|アリーナ\s*(ツアー|公演|ライブ)|\bIN\s+[A-Z0-9 .]*(DOME|ARENA)\b)/i;
// 「○○ TOUR」「WORLD TOUR」などの歌手のツアー（ツール・ド・○○は自転車レースなので除く）と、ホール・ドーム・アリーナ・劇場でのコンサート
const TOUR_RE = /\bTOUR\b(?!\s*DE\b)/i;
const HALL_RE = /(ドーム|アリーナ|ホール|劇場|会館|文化センター|DOME|ARENA|HALL)/i;
const SHOW_RE = /(コンサート|ライブ|LIVE|公演|リサイタル|CONCERT|KONZERT)/i;
/** 全国の大型ライブの会場（運営者の判断 2026-12-28：ドーム・武道館などの大型ライブは最重要で載せる＝前の「屋内の公演は載せない」より優先）。小さなホール・劇場は今までどおり載せない */
export const BIG_LIVE_RE = /東京ドーム(?!シティ|ホテル)|Kanadevia Hall|東京ガーデンシアター|サンドーム福井|TOKYO DOME CITY HALL|京セラドーム|バンテリンドーム|PayPayドーム|札幌ドーム|プレミストドーム|ベルーナドーム|日本武道館|(さいたまスーパー|GMO)アリーナ|Kアリーナ|横浜アリーナ|ぴあアリーナ|有明アリーナ|TOYOTA ARENA|ららアリーナ|Asue ?アリーナ|代々木第[一1]|大阪城ホール|IGアリーナ|GLION ARENA|マリンメッセ福岡|真駒内.*アリーナ|セキスイハイムスーパーアリーナ|ガイシホール|クロコくんホール|ワールド記念ホール|朱鷺メッセ|(ハピネス|HAPPINESS ?)アリーナ|HAPPINESS ARENA|広島グリーンアリーナ|幕張メッセ|国立競技場|日産スタジアム|味の素スタジアム|エコパアリーナ|沖縄(サントリー)?アリーナ/i;
export const indoorConcert = (name: string, venue?: string | null) =>
  !BIG_LIVE_RE.test(`${venue ?? ''} ${name}`) && (INDOOR_RE.test(name) || TOUR_RE.test(name) || (SHOW_RE.test(name) && HALL_RE.test(`${venue ?? ''} ${name}`))) && !/(カウントダウン|COUNTDOWN|年越)/i.test(name);

export function autoPublishBlocker(d: Extracted, isDuplicate: boolean): string | null {
  if (isDuplicate) return '既存のイベントと重複の可能性';
  if (!d.name?.trim()) return 'イベント名なし';
  if (!d.start_date || !DATE_RE.test(d.start_date)) return '開催日が未確認';
  const end = d.end_date && DATE_RE.test(d.end_date) ? d.end_date : d.start_date;
  if (end < todayJST()) return '終了済み';
  if (end < d.start_date) return '開催日が不正';
  if (!d.prefecture || !PREFECTURES.includes(d.prefecture)) return '都道府県が未確認';
  // 会場・住所は無くても公開する（運営者の判断：まず公開して、あやしいものは後で外す。会場が分からないと地図は作れないため、
  // 載せられる情報が無ければ会場マップの自動作成のあとで非公開に戻る＝settleAutoPublish）
  // 混雑（駐車場・トイレ）の共有に向かない種類は自動公開しない（候補に残すので、必要なら手で承認できる）
  if (NOT_CROWD_RE.test(d.name) || quietRite(d.name)) return '混雑の共有に向かない種類（展示・講座・式典など）';
  if (indoorConcert(d.name, d.venue_name)) return '屋内のドーム・アリーナ・ホールの公演';
  if (SMALL_LOCAL_RE.test(d.name)) return '小さな地域の行事（町内会・公民館・学校など）';
  // 期間の長いもの（31日超・初詣の期間を除く）は作らない（運営者の判断 2026-12）
  if (isLongRun(d.start_date, end)) return '期間が長い（31日超）';
  return null;
}

/** 候補を保存した直後に呼ぶ：条件を満たせば、承認を待たずにイベントを作って公開する（会場マップは定期実行で自動作成） */
export async function tryAutoPublish(candidateId: number, isDuplicate: boolean): Promise<'published' | string> {
  if ((await getSetting('auto_publish', '1')) !== '1') return '自動公開はOFF';
  const c = await one<{ id: number; data: string; source_url: string; status: string }>('SELECT id, data, source_url, status FROM event_candidates WHERE id = $1', [candidateId]);
  if (!c || c.status !== 'pending') return '処理済み';
  const d = JSON.parse(c.data) as Extracted & { map_links?: string[] };
  const why = autoPublishBlocker(d, isDuplicate);
  if (why) {
    await q('UPDATE event_candidates SET note = $1 WHERE id = $2', [`自動公開せず：${why}`, c.id]);
    return why;
  }
  await createEventFromCandidate({ id: c.id, source_url: c.source_url, d }, {
    name: d.name.trim(), start: d.start_date!, end: d.end_date && DATE_RE.test(d.end_date) && d.end_date >= d.start_date! ? d.end_date : d.start_date!,
    pref: d.prefecture!, publish: false, auto: true,
  });
  // 載せられる情報（公式の駐車場・シャトルバス・トイレ・飲食の情報）がすでにあれば、すぐ公開。無ければ会場マップの自動作成のあとに判断
  return 'published';
}

/**
 * 載せられる情報があるか：駐車場かトイレの場所（地図データ・公式の臨時駐車場・仮設トイレ）が1つ以上あること。
 * 駐車場もトイレも取れないイベントは公開しない（運営者の判断 2026-12：公式の案内文や交通規制だけでは出さない）。
 * 来場者のピン・かんたん表示の決まった項目は数えない。
 */
/** 最終確認のあとに公開を続けるのに要る、駐車場とトイレの合計（これ以下は非公開） */
export const FINAL_MIN_SPOTS = 5;
export async function hasUsefulInfo(eventId: number): Promise<boolean> {
  // 会場の位置が本当に分からないもの（loc_src = 'none'）は出さない（運営者の判断・2026-12：公式の臨時の案内が一覧にあっても）
  const r = await one<{ spots: number }>(`SELECT COUNT(*)::int AS spots FROM spots s JOIN spot_categories c ON c.id = s.category_id
      WHERE s.event_id = $1 AND NOT EXISTS (SELECT 1 FROM events e WHERE e.id = s.event_id AND e.loc_src = 'none') AND (s.generic = 0 OR s.source = 'official_temp') AND s.source NOT IN ('user', 'venue_off') AND c.slug IN ('toilet', 'parking')`, [eventId]);
  if (!r || r.spots <= 0) return false;
  // 直前の最終確認を済ませても、駐車場とトイレが合わせて5か所以下のものは出さない（運営者の判断・2026-12：当日に役に立たないため。公認・かんたん表示は除く）
  if (r.spots <= FINAL_MIN_SPOTS) {
    // 大きいイベント（警察の交通規制のお知らせ・管理画面の「特別」・名簿で「大」）は、少なくても出す（2026-12：本当に必要なものは必ず入れる）
    const e = await one<{ start_date: string; final_day: string; temp_at: number; official: number; map_mode: string; big: boolean }>(
      `SELECT e.start_date, e.final_day, e.temp_at, e.official, e.map_mode, ${BIG_EVENT_SQL} AS big FROM events e WHERE e.id = $1`, [eventId]);
    if (e && !e.official && !e.big && e.map_mode !== 'simple') {
      const f = finalDayOf(e.start_date, e.final_day), today = todayJST();
      if (today >= f && Number(e.temp_at) >= Date.parse(`${f}T00:00:00+09:00`)) return false;
    }
  }
  return true;
}

/** 同じ都道府県・同じ会場・日が重なる・同じ出演者（同じ催し）のページが、もう公開されているか */
export async function sameShowOut(eventId: number): Promise<boolean> {
  const e = await one<{ name: string; venue_name: string | null; prefecture: string; start_date: string; end_date: string }>('SELECT name, venue_name, prefecture, start_date, end_date FROM events WHERE id = $1', [eventId]);
  const key = (v: string | null) => (v ?? '').normalize('NFKC').replace(/[\s・（）()]/g, '').toLowerCase();
  const v = key(e?.venue_name ?? '');
  if (!e || v.length < 3) return false;
  const list = await q<{ name: string; venue_name: string | null }>('SELECT name, venue_name FROM events WHERE published = 1 AND is_sample = 0 AND id <> $1 AND prefecture = $2 AND start_date <= $4 AND end_date >= $3', [eventId, e.prefecture, e.start_date, e.end_date]);
  return list.some((x) => { const w = key(x.venue_name); return w.length >= 3 && (w.includes(v) || v.includes(w)) && sameAct(x.name, e.name); });
}

/** 自動で作ったイベントの公開・非公開を、載せられる情報の有無で決める（自動作成したもので、まだ終わっていないものだけ） */
export async function settleAutoPublish(eventId: number): Promise<'published' | 'hidden' | null> {
  const ev = await one<{ auto_published: number; published: number; start_date: string; end_date: string; name: string; venue_name: string | null }>('SELECT auto_published, published, start_date, end_date, name, venue_name FROM events WHERE id = $1', [eventId]);
  if (!ev || !ev.auto_published || ev.end_date < todayJST()) return null;
  // 掲載しない種類（展示・講座・小さな地域の行事など）は、情報があっても公開しない
  // 期間の長いもの（31日超・初詣の期間を除く）も公開しない（運営者の判断 2026-12）
  const ok = !notTarget(ev.name, ev.venue_name) && !isLongRun(ev.start_date, ev.end_date) && await hasUsefulInfo(eventId);
  // 同じ公演のページがもう公開されていれば出さない（2026-12-31：会場の予定表から作ったページと二重になっていた）
  if (ok && !ev.published && await sameShowOut(eventId)) return null;
  if (ok && !ev.published) { await q('UPDATE events SET published = 1, updated_at = $1 WHERE id = $2', [Date.now(), eventId]); return 'published'; }
  if (!ok && ev.published) { await q('UPDATE events SET published = 0, updated_at = $1 WHERE id = $2', [Date.now(), eventId]); return 'hidden'; }
  return null;
}
