import 'server-only';
import { getSetting, setSetting } from './collect/run';
import { q, mapFingerprint, touchIfMapChanged } from './db';
import { fillVenuePhoto } from './venuePhoto';
import { importOsmFacilities, osmDataBuilt } from './osm';
import { importGuideMap } from './guidemap';
import { settleAutoPublish } from './collect/publish';
import { todayJST } from './dates';
import { enrichOfficialInfo } from './collect/enrich';
import { importVenueArea } from './venueArea';
import { LONG_SQL, yearEndSql, yearEndWindow } from './priority';
import { BIG_EVENT_SQL, importTempFacilities, relocateTempItems, searchTempFacilities, TEMP_SEARCH_DAYS } from './tempFacilities';
import { assignFinalDays, FINAL_EARLIEST, MID_CHECK_DAYS, midCheckDue, newYearCheckDay, searchAgainWindow, tempDue } from './tempSchedule';
import { addDays } from './dates';
import { ensureVenue } from './venueLocate';

/**
 * 会場マップを自動で作る（人の手での位置合わせはしない）。
 * ① OpenStreetMap の常設トイレ・駐車場 → ② 公式ページのガイドマップから仮設のものを「目安」として追加。
 * どちらも見つからなければ、カードだけの表示のまま。
 */
export async function autoMap(eventId: number, opts: { guide?: boolean; recheckVenue?: boolean } = {}): Promise<string> {
  const msgs: string[] = [];
  const before = await mapFingerprint(eventId).catch(() => '');
  // 先に公式情報を補う（会場の市区町村・住所が分かれば、地図の位置を正しく決められる）
  try { const m = await enrichOfficialInfo(eventId); if (m) msgs.push(m); } catch (e) { msgs.push(`公式情報の補完に失敗：${e instanceof Error ? e.message : e}`); }
  // 会場の位置を確かめる（公式サイトの地図・住所・会場名から。市区町村の代表点は使わない・0円）
  try { const v = await ensureVenue(eventId, { force: opts.recheckVenue }); if (v.message) msgs.push(v.message); } catch { /* 前の位置のまま */ }
  const steps = opts.guide === false ? [importOsmFacilities] : [importOsmFacilities, importGuideMap];
  for (const step of steps) {
    try { msgs.push((await step(q, eventId)).message); } catch (e) { msgs.push(e instanceof Error ? e.message : String(e)); }
  }
  // 公式の仮設トイレ・臨時駐車場・乗り場（名前つき）
  try { const m = await importTempFacilities(eventId); if (m) msgs.push(m); } catch (e) { msgs.push(`仮設・臨時の読み取りに失敗：${e instanceof Error ? e.message : e}`); }
  try { const n = await relocateTempItems(eventId); if (n) msgs.push(`公式の案内 ${n}件 の位置を地図データの名前から合わせました`); } catch { /* 一覧のまま */ }
  // 会場の範囲（公園・広場の外形）を薄く囲う
  try {
    const m = await importVenueArea(q, eventId);
    if (m) {
      msgs.push(m);
      // 会場の範囲が分かったので、範囲の周りからトイレ・駐車場を探し直す（広い会場で端の方も拾う）
      const again = await importOsmFacilities(q, eventId).catch(() => null);
      if (again?.message) msgs.push(`範囲の周りで探し直し：${again.message}`);
    }
  } catch { /* 囲めなくても地図は使える */ }
  try { const m = await fillVenuePhoto(eventId); if (m) msgs.push(m); } catch { /* 写真はなくてもよい */ }
  await touchIfMapChanged(eventId, before).catch(() => {}); // 地図が変わったらサイトマップの lastmod も新しく
  return msgs.join(' ／ ');
}

/**
 * 手で位置を決めたイベント（まだ地図なし）に、まず地図データの駐車場・トイレだけを入れる（1か所1秒ほど・0円・AIなし・2026-12）。
 * くわしい地図づくり（公式サイト・ガイドマップの読み取り）はこのあと autoMapPending が1件ずつ進める。
 */
export async function quickMapSpecial(ms: number): Promise<string[]> {
  const t = Date.now(), out: string[] = [];
  const evs = await q<{ id: number; name: string }>(`SELECT id, name FROM events WHERE loc_src = 'manual' AND map_mode = 'simple' AND automap_at = 0
    AND lat <> 0 AND published = 1 AND is_sample = 0 AND end_date >= $1 ORDER BY special DESC, id LIMIT 50`, [todayJST()]);
  for (const e of evs) {
    if (Date.now() - t > ms) break;
    try { await importOsmFacilities(q, e.id); await q('UPDATE events SET updated_at = $1 WHERE id = $2', [Date.now(), e.id]); out.push(e.name); } catch { /* 次の回にまた */ }
  }
  return out;
}

/**
 * 会場マップを自動で作る対象：開催前・開催中の実イベントで、
 * かんたん表示（地図なし）か、自動で作った地図（手で描いた・マイマップの施設が無い）のもの。同じイベントは7日に1回まで試す。
 */
export async function autoMapPending(limit = 1): Promise<{ id: number; name: string; message: string }[]> {
  const weekAgo = Date.now() - 7 * 86400_000;
  const evs = await q<{ id: number; name: string }>(`SELECT e.id, e.name FROM events e
    WHERE e.end_date >= $1 AND e.is_sample = 0 AND (e.automap_at < $2 OR (e.start_date <= $4 AND e.automap_at < $5))
      AND (e.map_mode = 'simple' OR (e.map_mode = 'geo' AND NOT EXISTS (
        SELECT 1 FROM spots s WHERE s.event_id = e.id AND s.generic = 0 AND s.source = '')))
    -- まだ地図を作っていない（＝まだ公開できていない）イベントを先に、その中でも開催中→開催が近い順（運営者の判断：いまやっているイベントを優先）
    -- 3か月より先のイベントは後回し（直近のイベントを優先）
    -- 大きいイベント（警察の交通規制・特別・名簿で「大」）を先に（運営者の判断・2026-11）
    -- 年末年始は必ず厚く（期間が12/20〜1/10に重なるもの）→ 大きいイベント → 期間の長いもの（イルミネーションなど）は後ろへ（2026-12）
    ORDER BY (e.automap_at = 0 AND e.start_date <= $7) DESC, ${yearEndSql('$8', '$9')} DESC, ${BIG_EVENT_SQL} DESC, ${LONG_SQL} ASC, (e.start_date <= $6) DESC, (e.start_date <= $7) DESC, e.published, e.start_date LIMIT $3`,
    [todayJST(), weekAgo, limit, addDays(todayJST(), 14), Date.now() - 2 * 86400_000, todayJST(), addDays(todayJST(), 90), yearEndWindow(todayJST())[0], yearEndWindow(todayJST())[1]]);
  const out = [];
  for (const e of evs) {
    await q('UPDATE events SET automap_at = $1 WHERE id = $2', [Date.now(), e.id]); // 失敗しても毎回同じイベントで止まらないよう、先に記録
    let message = await autoMap(e.id);
    const settled = await settleAutoPublish(e.id).catch(() => null);
    if (settled === 'published') message += ' ／ 載せられる情報があるため公開しました';
    if (settled === 'hidden') message += ' ／ 載せられる情報が無いため非公開にしました';
    // 外部サービスの混雑などで取れなかったときは、7日待たずに翌日また試す
    if (/取得に失敗|接続できません|時間内に処理しきれ/.test(message)) await q('UPDATE events SET automap_at = $1 WHERE id = $2', [Date.now() - 6 * 86400_000, e.id]);
    out.push({ ...e, message });
  }
  return out;
}

/**
 * OpenStreetMap だけのやり直し（1時間ごと）：前回つながらなかったイベントを、AIを使わずに取り直す（費用0円）。
 * 公開の無料サーバーが混んでいて断られることがあるため。成功したら、載せられる情報の有無で公開・非公開を決める。
 */
export async function retryOsmPending(limit = 2): Promise<{ id: number; name: string; message: string }[]> {
  const evs = await q<{ id: number; name: string }>(`SELECT id, name FROM events
    WHERE osm_pending = 1 AND end_date >= $1 AND is_sample = 0 ORDER BY osm_tried_at, start_date LIMIT $2`, [todayJST(), limit]);
  const out = [];
  for (const e of evs) {
    await q('UPDATE events SET osm_tried_at = $1 WHERE id = $2', [Date.now(), e.id]); // 同じイベントばかり試さないよう、順番に回す
    let message: string;
    try {
      message = (await importOsmFacilities(q, e.id, { patient: true })).message;
      // つながったが取れなかった（会場の位置が不明など）：やり直しても変わらないので対象から外す（7日ごとの自動作成では引き続き試す）
      await q('UPDATE events SET osm_pending = 0 WHERE id = $1', [e.id]);
    } catch (err) { message = err instanceof Error ? err.message : String(err); }
    const settled = await settleAutoPublish(e.id).catch(() => null);
    if (settled === 'published') message += ' ／ 載せられる情報があるため公開しました';
    if (settled === 'hidden') message += ' ／ 載せられる情報が無いため非公開にしました';
    out.push({ ...e, message });
  }
  return out;
}

/**
 * 臨時・仮設の Web 検索（1時間ごと・1回1件）：開催2週間前から開催中までの公開中のイベントで、臨時の情報がまだ0件のもの。
 * 地図の自動作成（60秒の制限）とは分けて動かす。見つかれば地図に入り、載せられる情報の判定もやり直す。
 */
/** 初詣・年越しの中心の日（12/31〜1/3）。今日から見て次の年末年始 */
function newYearCore(today: string): [string, string] {
  const y = Number(today.slice(0, 4)) - (Number(today.slice(5, 7)) >= 6 ? 0 : 1);
  return [`${y}-12-31`, `${y + 1}-01-03`];
}

export async function searchTempPending(): Promise<{ id: number; name: string; message: string } | null> {
  const today = todayJST();
  // 公式の臨時駐車場はいちばん大事な情報：①前日のもの ②まだ一度も調べていないもの ③開催が近い順。
  // 調べるのは「集めたとき」と「前日」だけ（tempDue）。前日は、すでに臨時の情報があっても追加・変更を探す
  // 初詣・年越し（期間が12/31〜1/3に重なるもの）も対象（運営者の判断 2026-12：初詣に向けてページを厚く・12/17・12/26 にも探す）
  const [ny1, ny2] = newYearCore(today);
  const rows = await q<{ id: number; name: string; start_date: string; end_date: string; final_day: string; temp_search_at: number; has_temp: boolean }>(`SELECT e.id, e.name, e.start_date, e.end_date, e.final_day, e.temp_search_at,
      EXISTS (SELECT 1 FROM spots s WHERE s.event_id = e.id AND s.source = 'official_temp') AS has_temp
    FROM events e WHERE e.end_date >= $1 AND e.start_date <= $2 AND e.is_sample = 0 AND e.status <> 'canceled'
      AND (${BIG_EVENT_SQL} OR (e.start_date <= $5 AND e.end_date >= $4))
    ORDER BY (e.start_date <= $3) DESC, e.police DESC, (e.temp_search_at = 0) DESC, ${BIG_EVENT_SQL} DESC, e.published DESC, e.start_date, e.temp_search_at LIMIT 400`,
    [today, addDays(today, TEMP_SEARCH_DAYS), addDays(today, FINAL_EARLIEST), ny1, ny2]);
  const e = rows.filter((r) => (!r.has_temp || searchAgainWindow(r.start_date, r.end_date, today, r.final_day)) && tempDue(r.start_date, Number(r.temp_search_at), today, r.final_day, r.end_date));
  if (!e[0]) return null;
  let message = await searchTempFacilities(e[0].id).catch((err) => `失敗：${err instanceof Error ? err.message : err}`);
  if (/追加しました/.test(message)) {
    await relocateTempItems(e[0].id).catch(() => 0);
    const settled = await settleAutoPublish(e[0].id).catch(() => null);
    if (settled === 'published') message += ' ／ 載せられる情報があるため公開しました';
  }
  return { ...e[0], message: message || '見つかりませんでした' };
}

/**
 * 前日の読み直し（運営者の判断・2026-11：調べ直しは前日だけ）。開催前日のイベントの公式サイト・PDF（臨時駐車場・仮設トイレ・乗り場）と
 * 案内文（駐車場・交通規制など）を1回だけ読み直す。中身が前と同じなら AI には読ませない（0円）。
 */
/**
 * 全国の地図データ（月1回・手動でも作り直す）が新しくなったら、そのデータでまだ作っていないイベントのトイレ・駐車場を入れ直す。
 * AI は使わない（0円）。開催中 → 開催が近い順。1回の定期実行で、時間の許すかぎり数件（運営者の判断・2026-12：いま見られているページから先に）。
 * 遠い施設を外す・新しい種類（駅・道の駅・公共施設・スーパーなど）を足すのも、ここで反映される。
 */
export async function refreshOsmStale(budgetMs = 20_000, max = 8): Promise<{ id: number; name: string; message: string }[]> {
  const built = await osmDataBuilt();
  if (!built) return [];
  const t0 = Date.now(), today = todayJST(), out = [];
  const evs = await q<{ id: number; name: string }>(`SELECT id, name FROM events
    WHERE end_date >= $1 AND is_sample = 0 AND map_mode = 'geo' AND (lat <> 0 OR lng <> 0) AND osm_built <> $2
    ORDER BY (start_date <= $1) DESC, start_date LIMIT $3`, [today, built, max]);
  for (const e of evs) {
    if (Date.now() - t0 > budgetMs) break;
    await q('UPDATE events SET osm_built = $1 WHERE id = $2', [built, e.id]); // 失敗しても同じイベントで止まらないよう先に記録
    const before = await mapFingerprint(e.id).catch(() => '');
    const r = await importOsmFacilities(q, e.id).catch((err) => ({ message: err instanceof Error ? err.message : String(err) }));
    await relocateTempItems(e.id).catch(() => 0); // 新しいデータ（駅・バス停など）で、位置の分からない乗り場・臨時駐車場を探し直す
    await touchIfMapChanged(e.id, before).catch(() => {});
    await settleAutoPublish(e.id).catch(() => null);
    out.push({ id: e.id, name: e.name, message: r.message });
  }
  return out;
}

/**
 * 最終確認の日を決める（運営者の判断・2026-12・1時間に1回・0円）：これから5日以内に始まるイベントを大きい順に、
 * 前日に入りきるなら前日、いっぱいなら2日前、3日前…（最大5日前）。大型ほど直前に調べ、小さいものほど早めに済ませる。
 * 大きさ＝大型（交通規制・特別・名簿で「大」）＞ 警察 ＞ 公開中 ＞ 直近7日の閲覧数。すでに最終確認を済ませたものは動かさない。
 */
export async function planFinalDays(force = false): Promise<number> {
  const { getSetting, setSetting } = await import('./collect/run');
  if (!force && Date.now() - (Number(await getSetting('final_plan_at', '0')) || 0) < 3600_000) return 0;
  await setSetting('final_plan_at', String(Date.now()));
  const today = todayJST();
  const rows = await q<{ id: number; start_date: string; final_day: string; temp_at: number; size: number }>(`SELECT e.id, e.start_date, e.final_day, e.temp_at,
      ((${BIG_EVENT_SQL})::int * 100000 + e.police * 50000 + e.published * 10000
        + LEAST(9999, COALESCE((SELECT SUM(v.views) FROM event_views v WHERE v.event_id = e.id AND v.day >= $3), 0)))::int AS size
    FROM events e WHERE e.start_date > $1 AND e.start_date <= $2 AND e.is_sample = 0 AND e.status <> 'canceled'`,
    [today, addDays(today, 1 + 5), addDays(today, -7)]);
  const dayStart = (d: string) => Date.parse(`${d}T00:00:00+09:00`);
  const plan = assignFinalDays(rows.map((r) => {
    const f = r.final_day || addDays(r.start_date, -1);
    // 最終確認の日が今日以前で、その日以降に調べ済み＝確定（動かさない）
    const done = f <= today && Number(r.temp_at) >= dayStart(f) ? f : undefined;
    return { id: r.id, start: r.start_date, size: Number(r.size), done };
  }), today);
  let n = 0;
  for (const r of rows) {
    const d = plan.get(r.id);
    if (d && d !== r.final_day) { await q('UPDATE events SET final_day = $1 WHERE id = $2', [d, r.id]); n++; }
  }
  return n;
}

export async function refreshFinalPending(mode: 'final' | 'newyear' = 'final'): Promise<{ id: number; name: string; message: string } | null> {
  const today = todayJST();
  // 途中で時間切れ（60秒）になると「済み」の時刻が残らず、毎回同じイベントを選んで先に進めなくなる（2026-12 の点検で見つけた）。
  // 始める前に「今日試した回数」を記録し、同じ日に2回試したものは飛ばす（次の日にまた試す）
  const tries = JSON.parse(await getSetting('final_tries', '{}')) as Record<string, [string, number]>;
  const tooMany = (id: number) => tries[id]?.[0] === today && tries[id][1] >= 2;
  let e: { id: number; name: string } | undefined;
  if (mode === 'final') {
    // 最終確認の日が来たイベント（ふつうは前日。大型イベントが重なる日は小さいものほど早めに＝planFinalDays）。
    // 開催が近い順 → 大きい順。回りきらなかったものは当日の朝まで続ける（2026-12）
    await planFinalDays().catch(() => null);
    const rows = await q<{ id: number; name: string; start_date: string; final_day: string; temp_at: number }>(`SELECT id, name, start_date, final_day, temp_at FROM events e
      WHERE start_date >= $1 AND start_date <= $2 AND is_sample = 0 AND status <> 'canceled'
      ORDER BY start_date, ${BIG_EVENT_SQL} DESC, published DESC, temp_at LIMIT 600`, [today, addDays(today, FINAL_EARLIEST)]);
    e = rows.find((r) => !tooMany(r.id) && tempDue(r.start_date, Number(r.temp_at), today, r.final_day));
  } else {
    // 初詣・年越し（期間が12/31〜1/3に重なるもの）の途中の確認（12/17・12/26・運営者の判断 2026-12・newYearChecks）。
    // 最終確認・自動収集とは別の枠で30分に1件（2026-12：同じ枠に入れたら自動収集の順番が回らず、新しいイベントが入らなくなったため）
    const [ny1, ny2] = newYearCore(today);
    const rows = await q<{ id: number; name: string; start_date: string; end_date: string; final_day: string; temp_at: number }>(`SELECT id, name, start_date, end_date, final_day, temp_at FROM events e
      WHERE ((start_date <= $3 AND end_date >= $2) OR start_date <= $4) AND start_date > $1 AND is_sample = 0 AND status <> 'canceled'
      ORDER BY ${BIG_EVENT_SQL} DESC, published DESC, start_date, temp_at LIMIT 400`, [today, ny1, ny2, addDays(today, MID_CHECK_DAYS)]);
    e = rows.find((r) => { if (tooMany(r.id)) return false; if (midCheckDue(r.start_date, Number(r.temp_at), today, r.final_day)) return true; const d = newYearCheckDay(r.start_date, r.end_date, today, r.final_day); return !!d && Number(r.temp_at) < Date.parse(`${d}T00:00:00+09:00`); });
  }
  if (!e) return null;
  for (const k of Object.keys(tries)) if (tries[k][0] !== today) delete tries[k];
  tries[e.id] = [today, (tries[e.id]?.[0] === today ? tries[e.id][1] : 0) + 1];
  await setSetting('final_tries', JSON.stringify(tries));
  const msgs: string[] = [];
  // 当日に臨む前の精査（運営者の判断・2026-12）：①会場の位置 ②公式の案内文 ③臨時駐車場・仮設トイレ・乗り場 ④ガイドマップ ⑤位置合わせ ⑥公開の判断
  if (mode === 'final') try {
    const before = await mapFingerprint(e.id).catch(() => '');
    const v = await ensureVenue(e.id, { force: true });
    if (v.changed) {
      msgs.push(v.message);
      await importOsmFacilities(q, e.id).catch(() => null);
      await importVenueArea(q, e.id).then((m) => (m ? importOsmFacilities(q, e.id) : null)).catch(() => null);
      await touchIfMapChanged(e.id, before).catch(() => {});
    }
  } catch { /* 前の位置のまま */ }
  try { const m = await enrichOfficialInfo(e.id); if (m) msgs.push(m); } catch (err) { msgs.push(`案内文の読み直しに失敗：${err instanceof Error ? err.message : err}`); }
  try { const m = await importTempFacilities(e.id); if (m) msgs.push(m); } catch (err) { msgs.push(`臨時・仮設の読み直しに失敗：${err instanceof Error ? err.message : err}`); }
  // ガイドマップも前日に探し直す（今年の地図だけ・前と同じ地図なら読まない＝0円）
  try { const g = await importGuideMap(q, e.id); if (g.message) msgs.push(g.message); } catch (err) { msgs.push(`ガイドマップの読み直しに失敗：${err instanceof Error ? err.message : err}`); }
  // 読めなかったときも、同じイベントで止まり続けないよう時刻を進める
  await q('UPDATE events SET temp_at = GREATEST(temp_at, $1) WHERE id = $2', [Date.now(), e.id]);
  try { const n = await relocateTempItems(e.id); if (n) msgs.push(`公式の案内 ${n}件 の位置を合わせました`); } catch { /* 一覧のまま */ }
  const settled = await settleAutoPublish(e.id).catch(() => null);
  if (settled === 'published') msgs.push('載せられる情報があるため公開しました');
  return { id: e.id, name: e.name, message: msgs.join(' ／ ') || '新しい案内はありませんでした' };
}

/**
 * 地図の位置がまだ分からない公式の臨時駐車場・仮設トイレ・乗り場を、名前からもう一度探す（0円・2026-12）。
 * 開催中と2週間以内のイベントから、1回2件まで。同じイベントは3日に1回まで（Nominatim・国土地理院の負担を抑える）。
 */
export async function relocatePending(limit = 1): Promise<{ id: number; name: string; found: number }[]> {
  const today = todayJST();
  const { getSetting, setSetting } = await import('./collect/run');
  const rows = await q<{ id: number; name: string }>(`SELECT e.id, e.name FROM events e WHERE e.end_date >= $1 AND e.start_date <= $2 AND (e.lat <> 0 OR e.lng <> 0)
      AND EXISTS (SELECT 1 FROM spots s WHERE s.event_id = e.id AND s.source = 'official_temp' AND s.generic = 1)
    ORDER BY e.start_date LIMIT 40`, [today, addDays(today, 14)]);
  const out: { id: number; name: string; found: number }[] = [];
  for (const r of rows) {
    if (out.length >= limit) break;
    const key = `temp_locate_${r.id}`;
    if (Date.now() - (Number(await getSetting(key, '0')) || 0) < 3 * 86400_000) continue;
    await setSetting(key, String(Date.now()));
    const before = await mapFingerprint(r.id);
    const found = await relocateTempItems(r.id).catch(() => 0);
    if (found) await touchIfMapChanged(r.id, before).catch(() => {});
    out.push({ id: r.id, name: r.name, found });
  }
  return out;
}

/**
 * 会場の位置の点検（2026-12・0円・tick で15分ごと）：まだ調べていない開催前・開催中のイベントから順に、会場の位置を
 * 公式サイトの地図・住所・会場名で確かめる。位置が変わったら、その場でトイレ・駐車場・会場の範囲・臨時の位置を選び直し、公開・非公開も決め直す。
 */
export async function checkVenuePending(budgetMs = 25_000): Promise<{ id: number; name: string; message: string }[]> {
  const t0 = Date.now();
  const rows = await q<{ id: number; name: string }>(`SELECT e.id, e.name FROM events e WHERE e.end_date >= $1 AND e.is_sample = 0 AND e.loc_src = ''
    ORDER BY e.published DESC, ${BIG_EVENT_SQL} DESC, e.start_date LIMIT 5`, [todayJST()]);
  const out = [];
  for (const r of rows) {
    if (Date.now() - t0 > budgetMs) break;
    const before = await mapFingerprint(r.id).catch(() => '');
    const v = await ensureVenue(r.id, { force: true }).catch((e) => ({ changed: false, message: `失敗：${e instanceof Error ? e.message : e}` }));
    let message = v.message;
    if (v.changed) {
      const ev = (await q<{ lat: number; lng: number }>('SELECT lat, lng FROM events WHERE id = $1', [r.id]))[0];
      if (ev && (ev.lat || ev.lng)) {
        try { message += ` ／ ${(await importOsmFacilities(q, r.id)).message}`; } catch (e) { message += ` ／ ${e instanceof Error ? e.message : e}`; }
        try { const m = await importVenueArea(q, r.id); if (m) { message += ` ／ ${m}`; await importOsmFacilities(q, r.id).catch(() => null); } } catch { /* 囲めなくてもよい */ }
        try { const n = await relocateTempItems(r.id); if (n) message += ` ／ 公式の案内 ${n}件 の位置を合わせ直しました`; } catch { /* 一覧のまま */ }
      }
      const settled = await settleAutoPublish(r.id).catch(() => null);
      if (settled === 'published') message += ' ／ 公開しました';
      if (settled === 'hidden') message += ' ／ 載せられる情報が無いため非公開にしました';
      await touchIfMapChanged(r.id, before).catch(() => {});
    }
    out.push({ ...r, message: message || '会場の位置はそのまま' });
  }
  return out;
}
