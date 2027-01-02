import { tickRests } from '@/lib/tickRest';
import { NextResponse } from 'next/server';
import { guideSrcStep } from '@/lib/guidemap';
import { officialXStep } from '@/lib/officialX';
import { photoSeasonStep } from '@/lib/venuePhoto';
import { cronAuthorized } from '@/lib/cron';
import { runSnsCron } from '@/lib/sns/auto';
import { collectStep, discoverStep, healthStep } from '@/lib/collect/cronSteps';
import { portalStep, portalStats } from '@/lib/collect/portal';
import { policeSearchStep, policeStep, policeStats } from '@/lib/collect/police';
import { notifyLiveDrafts, notifySnsDrafts } from '@/lib/sns/notify';
import { checkVenuePending, autoMapPending, quickMapSpecial, refreshFinalPending, refreshOsmStale, relocatePending, retryOsmPending, searchTempPending } from '@/lib/automap';
import { translatePending } from '@/lib/translate';
import { gscCheckStep } from '@/lib/gscIndex';
import { pingIndexNow } from '@/lib/indexnow';
import { getSetting, setSetting } from '@/lib/collect/run';
import { newYearFixStep } from '@/lib/collect/sweep';
import { q } from '@/lib/db';
import { syncVenueFloors } from '@/lib/venueFloor';
import { addDays, todayJST } from '@/lib/dates';
import { liveCalendarStep } from '@/lib/collect/liveCalendar';
import { fanCalendarStep } from '@/lib/collect/fanCalendar';
import { arenaCalendarStep } from '@/lib/collect/arenaCalendar';
import { goodsFindStep } from '@/lib/collect/goodsFind';
import { warmDrafts } from '@/lib/ogImage';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * 15分ごとに外から1回呼ぶだけの定期実行（GitHub Actions の予定実行は実際には数時間に1回しか動かないため）。
 * 毎回：X の下書き作成・自動投稿（前日・当日・現地の混雑は時刻が大事）。
 * そのあと、重い処理を1回に1つだけ（60秒の制限に収めるため）。前回からの間隔がいちばん過ぎているものから順に。
 */
const JOBS: { key: string; everyMin: number; run: () => Promise<unknown> }[] = [
  // 自動収集（GitHub から本番につながらないことがあるため、ここでも回す）
  { key: 'discover', everyMin: 30, run: () => discoverStep() },
  { key: 'collect', everyMin: 30, run: () => collectStep() },
  { key: 'health', everyMin: 24 * 60, run: () => healthStep() },
  { key: 'temp_search', everyMin: 30, run: () => searchTempPending() }, // 公式の臨時駐車場（1回 約5円・2026-12：初詣で対象が増えたため30分に1件）
  { key: 'temp_final', everyMin: 15, run: () => refreshFinalPending('final') },
  { key: 'temp_newyear', everyMin: 30, run: () => refreshFinalPending('newyear') }, // 初詣・年越しの途中の確認（12/17・12/26）
  { key: 'newyear_fix', everyMin: 30, run: () => newYearFixStep() }, // 年末年始の名所・冬の大きな行事を必ず載せる（大型扱い・まだ無いものを1か所ずつ探す・12/1〜2/15）
  // まとめサイトの下調べ名簿（0円中心）と、警察の交通規制のお知らせとの照合
  { key: 'portal', everyMin: 15, run: () => portalStep() },
  { key: 'police', everyMin: 30, run: () => policeStep() }, // 直前（1週間前〜当日）の公式サイト・PDFの読み直し
  { key: 'police_search', everyMin: 30, run: () => policeSearchStep() }, // 警察のお知らせにだけ載っているイベントの公式サイトを探して掲載へ（1件・約5円）
  { key: 'live_cal2', everyMin: 24 * 60, run: () => liveCalendarStep() }, // ドーム・武道館の公演とサッカー日本代表戦を公式カレンダーから（0円・2026-12-28）
  { key: 'arena_cal', everyMin: 24 * 60, run: () => arenaCalendarStep() }, // 大きなアリーナの公式の予定表から、ライブのページを作る（0円・2027-01-01）
  { key: 'fan_cal', everyMin: 24 * 60, run: () => fanCalendarStep() }, // にじさんじ・ホロライブ・ミュージカル『刀剣乱舞』の公式日程から（0円・2026-12-28）
  { key: 'goods_find', everyMin: 30, run: () => goodsFindStep() }, // 公式のグッズの商品名（1件 約5〜10円・この機能の月の上限600円）
  { key: 'translate', everyMin: 30, run: () => translatePending(3) },
  { key: 'osm_retry', everyMin: 60, run: () => retryOsmPending(1) },
  { key: 'temp_locate', everyMin: 60, run: () => relocatePending(1) }, // 位置の分からない公式の臨時駐車場などを名前から探し直す（0円）
  { key: 'indexnow', everyMin: 60, run: () => pingIndexNow() },
  { key: 'gsc_check', everyMin: 60, run: () => gscCheckStep() }, // Google に登録されたかを確かめる（0円・2026-12）
  { key: 'official_x', everyMin: 60, run: () => officialXStep() }, // 公式サイトに貼ってある公式 X のリンクを拾う（0円・2026-12）
  { key: 'photo_season', everyMin: 60, run: () => photoSeasonStep() }, // 会場の写真が季節に合うか確かめる（0円・2026-12）
  { key: 'guide_src', everyMin: 60, run: () => guideSrcStep() }, // ガイドマップの出典＝地図がのっているページを探し直す（0円・2026-12）
];

export async function POST(req: Request) {
  if (!cronAuthorized(req)) return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });
  // ?status=1：動かさずに、各処理を最後に動かした時刻（日本時間）だけを返す（点検用）
  if (new URL(req.url).searchParams.get('status')) {
    const last: Record<string, string> = {};
    // サーバー（Vercel の関数）とデータベース（Neon）の地域。ずれていると、問い合わせ1回ごとに遠回りになる
    const dbHost = (() => { try { return new URL(process.env.DATABASE_URL || process.env.POSTGRES_URL || '').hostname; } catch { return ''; } })();
    const region = { fn: process.env.VERCEL_REGION || '', db: dbHost.match(/\.([a-z]{2}-[a-z]+-\d)\.aws\.neon/)?.[1] || dbHost.split('.').slice(1).join('.') || '' };
    for (const j of [{ key: 'automap' }, { key: 'venue_check' }, ...JOBS]) {
      const t = Number(await getSetting(`tick_last_${j.key}`, '0')) || 0;
      last[j.key] = t ? new Date(t + 9 * 3600_000).toISOString().slice(0, 16).replace('T', ' ') : 'まだ';
      const m = await getSetting(`tick_msg_${j.key}`, '');
      if (m) last[`${j.key}_result`] = m;
    }
    // 終わっていないイベントの内訳（公開・非公開の理由の目安）
    const [stats] = await q<Record<string, number>>(`SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE published = 1)::int AS published,
        COUNT(*) FILTER (WHERE published = 0 AND auto_published = 1)::int AS waiting,
        COUNT(*) FILTER (WHERE published = 0 AND auto_published = 1 AND automap_at = 0)::int AS waiting_not_mapped,
        COUNT(*) FILTER (WHERE published = 0 AND auto_published = 1 AND automap_at > 0 AND lat = 0 AND lng = 0)::int AS waiting_no_location,
        COUNT(*) FILTER (WHERE published = 0 AND auto_published = 1 AND automap_at > 0 AND (lat <> 0 OR lng <> 0))::int AS waiting_mapped_no_info,
        COUNT(*) FILTER (WHERE start_date <= $1)::int AS ongoing,
        COUNT(*) FILTER (WHERE start_date <= $1 AND published = 1)::int AS ongoing_published,
        COUNT(*) FILTER (WHERE start_date > $2)::int AS over_90days,
        COUNT(*) FILTER (WHERE loc_src = '')::int AS venue_unchecked
      FROM events WHERE is_sample = 0 AND end_date >= $1`, [todayJST(), addDays(todayJST(), 90)]);
    const themes = await q<{ theme: string; n: number }>(`SELECT g.name AS theme, COUNT(*)::int AS n FROM events e JOIN genres g ON g.id = e.genre_id
      WHERE e.is_sample = 0 AND e.end_date >= $1 GROUP BY g.name ORDER BY n DESC`, [todayJST()]);
    // 点検用：AIの費用の記録（直近）と、前回の自動収集のエラーの全文
    const spendLog = (JSON.parse(await getSetting('discover_log', '[]')) as { at: number; message: string }[]).slice(0, 15)
      .map((l) => `${new Date(l.at + 9 * 3600_000).toISOString().slice(5, 16).replace('T', ' ')} ${l.message}`);
    const lastRun = await q<{ log: string }>('SELECT log FROM crawl_runs ORDER BY id DESC LIMIT 1').catch(() => []);
    const lastError = (lastRun[0]?.log ?? '').split('\n').filter((l) => /失敗|エラー|error/i.test(l)).slice(0, 3).map((l) => l.slice(0, 400));
    // 点検用：地図の位置が未確認の公式の臨時・仮設・乗り場（名前を見て、位置探しの改善に使う）
    const unplaced = (await q<{ ev: string; name: string; note: string }>(`SELECT e.name AS ev, s.name, s.note FROM spots s JOIN events e ON e.id = s.event_id
      WHERE s.source = 'official_temp' AND s.generic = 1 AND e.published = 1 AND e.end_date >= $1 ORDER BY e.start_date LIMIT 300`, [todayJST()]).catch(() => []))
      .map((r) => `${r.ev}｜${r.name}｜${r.note.slice(0, 60)}`);
    return NextResponse.json({ ok: true, region, unplaced, spendLog, lastError, last, mail: !!(process.env.RESEND_API_KEY && process.env.CONTACT_EMAIL), stats, themes,
      portal: await portalStats().catch(() => null), police: await policeStats().catch(() => null) });
  }
  if (tickRests()) return NextResponse.json({ ok: true, job: null, skipped: 'rest' }); // 夜中の半分の回はデータベースを起こさない
  const out: Record<string, unknown> = {};
  try { out.sns = await runSnsCron(); } catch (e) { out.sns = { error: e instanceof Error ? e.message : String(e) }; }
  const warm = warmDrafts().catch(() => 0); // X のサムネを先に作っておく（v34.0）
  try { const m = await notifySnsDrafts(); if (m) out.snsMail = m; } catch { /* 知らせは無くてもよい */ }
  try { const m = await notifyLiveDrafts(); if (m) out.snsLive = m; } catch { /* 知らせは無くてもよい */ }
  out.ogWarm = await warm;
  const started = Date.now();
  // 夜中（日本時間0〜6時）は重い処理を30分に1回だけ（運営者の判断 2026-12：Vercel の使用量を抑えるため。
  // 夜は検索も投稿も少なく、収集・地図づくりは朝にまとめて進めても間に合う）。X の下書きと知らせは毎回動かす
  // あわせて、Vercel の定期実行と cron-job.org の両方から呼ばれても重い処理を二重に回さないよう、昼も10分は空ける（2026-12）
  const jstHour = new Date(started + 9 * 3600_000).getUTCHours();
  const lastHeavy = Number(await getSetting('tick_last_heavy', '0')) || 0;
  if (started - lastHeavy < (jstHour < 6 ? 25 : 10) * 60_000) return NextResponse.json({ ok: true, job: null, skipped: jstHour < 6 ? 'night' : 'recent', ...out });
  await setSetting('tick_last_heavy', String(started));
  try { const r = await quickMapSpecial(20_000); if (r.length) out.quickMap = r; } catch { /* 次の回にまた */ }
  try { const n = await syncVenueFloors(q); if (n) out.venueFloor = n; } catch { /* 次の回にまた */ } // 地図ができたばかりのイベントにも、同じ回で館内のトイレを入れる
  // 自動収集が後回しにされ続けないように（2026-12：地図の処理が毎回30秒を超えると、収集・名簿が何日も動かないことがあった）。
  // 自動収集・名簿・AIで探すのどれかが2時間以上動いていなければ、この回は地図の処理を飛ばしてそちらを先に回す
  // 2026-12 見直し：収集の3つだけでなく、どの処理も「間隔の3倍（最低2時間）」を超えて動いていなければ、この回は地図の処理を飛ばしてそれを先に回す
  // （地図の処理が毎回長いと、警察のお知らせの照合・臨時駐車場の検索などが何日も回らないことがあり得たため）
  const lastOf = new Map<string, number>();
  for (const j of JOBS) lastOf.set(j.key, Number(await getSetting(`tick_last_${j.key}`, '0')) || 0);
  const starvedKeys = JOBS.filter((j) => started - (lastOf.get(j.key) ?? 0) > Math.max(2 * 3600_000, 3 * j.everyMin * 60_000)).map((j) => j.key);
  const starved = starvedKeys.length > 0;
  if (starved) out.starved = starvedKeys;
  // 会場マップの自動作成は毎回1件（地図ができないとイベントを公開できないため、いちばん優先）
  if (!starved) {
  await setSetting('tick_last_automap', String(started));
  try {
    const made = await autoMapPending(1);
    // 時間が残っていれば続けて作る（最大3件・2026-12：初詣の名所をまとめて公開したため、1回1件では年末に間に合わない）
    for (let i = 0; i < 2 && made.length && Date.now() - started < 15_000; i++) { const m = await autoMapPending(1); if (!m.length) break; made.push(...m); }
    out.automap = made;
  } catch (e) { out.automap = { error: e instanceof Error ? e.message : String(e) }; }
  await setSetting('tick_msg_automap', `${Math.round((Date.now() - started) / 1000)}秒 ${JSON.stringify(out.automap ?? null)}`.slice(0, 300)).catch(() => {});
  // 全国の地図データが新しくなっていれば、開催中のイベントから順にトイレ・駐車場を入れ直す（AI を使わない・0円・20秒まで）
  try { const r = await refreshOsmStale(Math.max(0, 25_000 - (Date.now() - started))); if (r.length) out.osmRefresh = r; } catch (e) { out.osmRefresh = { error: e instanceof Error ? e.message : String(e) }; }
  // 会場の位置の点検（0円・AIなし）：まだ調べていないイベントが残っていれば毎回少しずつ（10秒まで）。
  // ほかの重い処理と順番を取り合うと1時間に1回ほどしか動かず、すでにあるイベントの点検が何日もかかっていたため（運営者の判断 2026-12）
  if (Date.now() - started < 30_000) {
    try {
      const r = await checkVenuePending(Math.min(10_000, 35_000 - (Date.now() - started)));
      if (r.length) { out.venueCheck = r; await setSetting('tick_last_venue_check', String(Date.now())); await setSetting('tick_msg_venue_check', JSON.stringify(r).slice(0, 300)).catch(() => {}); }
    } catch (e) { out.venueCheck = { error: e instanceof Error ? e.message : String(e) }; }
  }
  }
  const now = Date.now();
  // 時間が残っていれば（60秒の制限の手前まで）、ほかの重い処理を1つ
  if (now - started > 30_000) return NextResponse.json({ ok: true, job: 'automap', ...out });
  // 間隔を過ぎている処理のうち、いちばん待っているものから。時間が残っていれば（開始から30秒まで）続けて最大3つ（2026-12：1つずつだと自動収集が数時間に1回になるため）
  const done: string[] = [];
  for (let n = 0; n < 3 && Date.now() - started < 30_000; n++) {
    const t = Date.now();
    let pick: (typeof JOBS)[number] | null = null, overdue = 0;
    for (const j of JOBS) {
      if (done.includes(j.key)) continue;
      const last = Number(await getSetting(`tick_last_${j.key}`, '0')) || 0;
      // 後回しにされていた収集の処理は、この回いちばん先に。新しいイベントを取り込む自動収集（collect）は、間隔が来ていればいつも先に
      // （2026-12：初詣の読み直しが増えて1回の持ち時間を使い切り、自動収集が数時間に1回になって「今日増えた」が0件になったため）
      const first = starvedKeys.includes(j.key) || (j.key === 'collect' && t - last >= j.everyMin * 60_000);
      const late = t - last - j.everyMin * 60_000 + (first ? 365 * 86400_000 : 0);
      if (late >= 0 && late >= overdue) { pick = j; overdue = late; }
    }
    if (!pick) break;
    done.push(pick.key);
    await setSetting(`tick_last_${pick.key}`, String(t)); // 失敗しても同じ処理で止まり続けないよう、先に記録
    try { out[pick.key] = await pick.run(); } catch (e) { out[pick.key] = { error: e instanceof Error ? e.message : String(e) }; }
    // 点検用に、最後の結果を短く残す
    await setSetting(`tick_msg_${pick.key}`, JSON.stringify(out[pick.key] ?? null).slice(0, 2000)).catch(() => {});
  }
  return NextResponse.json({ ok: true, job: done.join(',') || null, ...out });
}
export const GET = POST;
