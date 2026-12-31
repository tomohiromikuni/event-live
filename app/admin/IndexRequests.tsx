import { hallPage } from '@/lib/hall';
import { BIG_LIVE_RE } from '@/lib/collect/publish';
import { q } from '@/lib/db';
import { todayJST, addDays } from '@/lib/dates';
import { getSetting } from '@/lib/collect/run';
import { BIG_EVENT_SQL } from '@/lib/tempFacilities';
import { yearEndSql, yearEndWindow } from '@/lib/priority';
import { newYearSeason, NEWYEAR_PATH } from '@/lib/areas';
import { ROSTER } from '@/lib/collect/roster';
import { INDEX_GOAL, WINTER_FAMOUS_RE, isNewYearEvent, newYearRush, orderForIndex } from '@/lib/indexRank';
import { coverageText, gscRows, gscState } from '@/lib/gscIndex';
import { GSC_KEEP_DAYS } from '@/lib/gscDone';
import { siteUrl } from '@/lib/site';
import { IndexList } from './IndexRow';

// Search Console（ドメインのプロパティ evenow.jp）。運営者の依頼 2026-12：ホームから開けるように・URL検査はURLを入れた状態で開く
export const INDEX_DAILY = 10;
const SC_PROP = 'sc-domain:evenow.jp';
export const SC_HOME = `https://search.google.com/search-console?resource_id=${encodeURIComponent(SC_PROP)}`;
const scInspect = (url: string) => `https://search.google.com/search-console/inspect?resource_id=${encodeURIComponent(SC_PROP)}&id=${encodeURIComponent(url)}`;

/**
 * Google に登録をお願いするページ（毎日10件（2026-12 に3件から増やした・URL検査の回数には Google 側の上限があるため、増やしすぎない）・運営者の判断 2026-12）。
 * Search Console の「URL検査」に貼り、「インデックス登録をリクエスト」を押してもらう（Google の API は求人・ライブ配信専用で使えないため手作業）。
 * 選び方：年末年始の特集のページ（1シーズンに1回）→ 開催の3週間前までに申請が済むように（順番の決まりは lib/indexRank.ts の orderForIndex）。12/20〜1/10はクリスマス・イルミネーションを出さない。数日で終わるものは登録が間に合わないため出さない（2026-12）。公開中・開催90日以内。押した時点で済み・もう出さない。
 */
/** 今日お願いするページ（1日10件・済みにした分は消え、次の日まで補充しない＝運営者の依頼 2026-12）。パソコン版のホームとスマホの管理ページで共用 */
const isFamous = (e: { name: string; prefecture: string }) => WINTER_FAMOUS_RE.test(e.name) || ROSTER.some(([pref, , key]) => pref === e.prefecture && key.split('|').some((k) => e.name.includes(k)));
export async function indexRequestState() {
  const today = todayJST();
  const done = JSON.parse(await getSetting('gsc_requested', '{}')) as Record<string, string>;
  const doneToday = Object.values(done).filter((d) => d === today).length;
  // 「次の10件を出す」を押した分（その日だけ・運営者の依頼 2026-12）
  const more = JSON.parse(await getSetting('gsc_more', '{}')) as { day?: string; n?: number };
  const left = Math.max(0, INDEX_DAILY + (more.day === today ? more.n ?? 0 : 0) - doneToday);
  // 本当に登録されたか（自動の確認・lib/gscIndex.ts）。登録済みは一覧から外す。一度コピーしたページは、未登録でももう出さない（運営者の依頼 2026-12-25「コピーされていないものだけ・重複しないように」）
  const gsc = await gscRows();
  const recent = new Set(Object.entries(done).filter(([, d]) => d >= addDays(today, -GSC_KEEP_DAYS)).map(([s]) => s));
  const all = (await q<{ slug: string; name: string; prefecture: string; venue_name: string; genre_slug: string; start_date: string; big: boolean }>(`SELECT e.slug, e.name, e.prefecture, e.venue_name, (SELECT slug FROM genres WHERE id = e.genre_id) AS genre_slug, e.start_date, ${BIG_EVENT_SQL} AS big FROM events e
    WHERE e.published = 1 AND e.is_sample = 0 AND e.end_date >= $1 AND e.start_date <= $2
      AND ((e.start_date <= $7 AND e.end_date >= $6) OR e.end_date >= $5)
    ORDER BY (e.start_date <= $7 AND e.end_date >= $6) DESC, ${yearEndSql('$3', '$4')} DESC, ${BIG_EVENT_SQL} DESC, e.start_date, e.id LIMIT 400`, [today, addDays(today, 90), ...yearEndWindow(today), addDays(today, 7), `${yearEndWindow(today)[0].slice(0, 4)}-12-29`, `${Number(yearEndWindow(today)[0].slice(0, 4)) + 1}-01-03`]).catch(() => [])).filter((r) => !gsc.get(r.slug)?.indexed && !recent.has(r.slug));
  const ordered = orderForIndex(all.map((r) => ({ ...r, famous: isFamous(r), live: hallPage(r) && BIG_LIVE_RE.test(r.venue_name) || /^サッカー日本代表/.test(r.name) })), today, yearEndWindow(today));
  // 目標（開催の3週間前）を過ぎているのに、まだ申請していないもの（1週間以上前＝まだ間に合うもの）
  const urgent = ordered.filter((r) => r.untilStart >= 7 && r.untilStart <= INDEX_GOAL).length;
  // 年末年始のページで、まだコピーしていない数（全部済んだのか、出ていないだけなのか分かるように・2026-12-25）
  const nyLeft = newYearRush(today) ? ordered.filter((r) => isNewYearEvent(r, today)).length : null;
  const rows = ordered.slice(0, left);
  const base = siteUrl();
  const out = rows.map((r) => ({ ...r, untilStart: r.untilStart as number | null, state: gsc.has(r.slug) ? coverageText(gsc.get(r.slug)!.coverage) : '', url: `${base}/events/${r.slug}`, inspect: scInspect(`${base}/events/${r.slug}`) }));
  // 年末年始の特集は先頭に（1ページの登録で、つながっている年末年始のイベントをまとめて見つけてもらう・1シーズンに1回・2026-12）
  const hub = `page:${NEWYEAR_PATH}`;
  if (left > 0 && newYearSeason(today) && !gsc.get(hub)?.indexed && !recent.has(hub)) {
    const url = `${base}${NEWYEAR_PATH}`;
    out.unshift({ slug: hub, name: '年末年始の特集（いちばん先に）', prefecture: '', famous: false, live: false, venue_name: '', genre_slug: '', start_date: today, big: true, rank: 1, untilStart: null as number | null, state: '', url, inspect: scInspect(url) });
  }
  // 日付順の一覧があるページも1シーズンに1回（ここから全部のイベントへつながっている・2026-12-31）
  const list = 'page:/areas';
  if (left > 0 && !recent.has(list)) {
    const url = `${base}/areas`;
    out.unshift({ slug: list, name: 'これからのイベントの一覧（いちばん先に）', prefecture: '', famous: false, live: false, venue_name: '', genre_slug: '', start_date: today, big: true, rank: 1, untilStart: null as number | null, state: '', url, inspect: scInspect(url) });
  }
  // これから90日以内に始まる公開中のイベントのうち、確かめた数・登録済みの数・開催まで1週間以内なのに未登録の数
  const up = gsc.size ? await q<{ slug: string; start_date: string }>('SELECT slug, start_date FROM events WHERE published = 1 AND is_sample = 0 AND end_date >= $1 AND start_date <= $2', [today, addDays(today, 90)]).catch(() => []) : [];
  const seen = up.filter((e) => gsc.has(e.slug));
  const check = { state: gscState(), total: up.length, seen: seen.length, indexed: seen.filter((e) => gsc.get(e.slug)!.indexed).length,
    late: seen.filter((e) => !gsc.get(e.slug)!.indexed && e.start_date >= today && e.start_date <= addDays(today, 7)).length, message: await getSetting('tick_msg_gsc_check', '') };
  return { doneToday, nyLeft, urgent, check, rows: out.slice(0, left) };
}
export type GscCheck = Awaited<ReturnType<typeof indexRequestState>>['check'];
/** 登録の確認の結果を1〜2行で（パソコン・スマホ共用） */
export function GscSummary({ c }: { c: GscCheck }) {
  const err = /エラー/.test(c.message) ? (() => { try { return (JSON.parse(c.message) as { message?: string; error?: string }).message ?? (JSON.parse(c.message) as { error?: string }).error ?? ''; } catch { return ''; } })() : '';
  if (c.state === 'none') return null;
  return <div className="small" style={{ margin: '4px 0 6px', fontSize: 13 }}>
    {c.state === 'bad' ? <b style={{ color: '#b91c1c' }}>⚠️ GSC_SERVICE_ACCOUNT の値が読めません（JSON の中身を全部貼り直してください）</b> : <>
      {c.seen > 0 ? <b>✅ Google に登録済み {c.indexed}件 ／ 確かめた {c.seen}件</b> : <span>⏳ 登録されたかの確認は、1時間以内に始まります</span>}
      {c.late > 0 && <b style={{ display: 'block', color: '#b91c1c' }}>🔴 開催まで1週間以内で、まだ未登録：{c.late}件</b>}
      {err && <b style={{ display: 'block', color: '#b91c1c' }}>⚠️ {err}</b>}
    </>}
  </div>;
}
function GscSetup() {
  return <details className="small" style={{ margin: '4px 0 8px' }}><summary style={{ cursor: 'pointer', fontWeight: 800 }}>⚙️ Google に登録されたかを自動で確かめる（未設定・0円・最初に1回だけ）</summary>
    <ol style={{ margin: '6px 0', paddingLeft: 22, lineHeight: 1.8 }}>
      <li><a href="https://console.cloud.google.com/projectcreate" target="_blank" rel="noopener noreferrer">Google Cloud で新しいプロジェクトを作る ↗</a>（名前は「evenow」など・Search Console と同じ Google アカウントで）</li>
      <li><a href="https://console.cloud.google.com/apis/library/searchconsole.googleapis.com" target="_blank" rel="noopener noreferrer">「Google Search Console API」を開く ↗</a> →「有効にする」</li>
      <li><a href="https://console.cloud.google.com/iam-admin/serviceaccounts" target="_blank" rel="noopener noreferrer">「サービス アカウント」を開く ↗</a> →「サービス アカウントを作成」→ 名前だけ入れて「完了」（役割は付けない）</li>
      <li>できた行のメールアドレス（…gserviceaccount.com）をコピーし、<a href={`https://search.google.com/search-console/users?resource_id=${encodeURIComponent(SC_PROP)}`} target="_blank" rel="noopener noreferrer">Search Console の「ユーザーと権限」↗</a> →「ユーザーを追加」→ 貼り付け・権限「フル」</li>
      <li>サービス アカウントの行を押す →「鍵（キー）」→「鍵を追加」→「新しい鍵を作成」→「JSON」→ ファイルがダウンロードされる</li>
      <li>そのファイルをメモ帳で開き、中身を全部コピー → Vercel の Environment Variables に名前 <code>GSC_SERVICE_ACCOUNT</code> で貼り付け（Production・Sensitive）→ 保存して Redeploy。終わったらパソコンのファイルは消す</li>
    </ol>
    <p className="muted" style={{ margin: 0 }}>鍵の中身は、チャット・メールには貼らないでください。</p>
  </details>;
}
export async function indexRequestRows() { return (await indexRequestState()).rows; }

export default async function IndexRequests() {
  const { rows, doneToday, nyLeft, urgent, check } = await indexRequestState();
  if (!rows.length && !doneToday && check.state === 'none') return null;
  return (
    <div className="panel small" style={{ margin: '8px 0 12px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <strong>🔎 今日 Google に登録をお願いするページ（{INDEX_DAILY}件）</strong>
        <a className="btn small" href={SC_HOME} target="_blank" rel="noopener noreferrer">Search Console を開く ↗</a>
      </div>
      <p className="muted small" style={{ margin: '4px 0 6px' }}>
        「🔎 検査を開く」を押す（URL を入れた状態で Search Console が開きます）→「インデックス登録をリクエスト」を押す。開かないときは「📋 コピー」して Search Console の上の検索欄に貼ってください。どちらも押した時点で済みになって消えます（1日{INDEX_DAILY}件・一度コピーしたページは、もう出しません）。
      </p>
      {check.state === 'none' ? <GscSetup /> : <GscSummary c={check} />}
      {newYearRush(todayJST()) && <p className="small" style={{ margin: '0 0 6px', fontWeight: 800 }}>{nyLeft ? `🎍 年末年始を先に出しています（まだコピーしていない年末年始のページ：のこり${nyLeft}件）` : '✅ 年末年始のページは全部コピー済みです。いまは1〜2月の有名な行事を出しています'}</p>}
      {urgent > 0 && !newYearRush(todayJST()) && <p className="small" style={{ margin: '0 0 6px', fontWeight: 800, color: urgent > INDEX_DAILY * 7 ? '#b91c1c' : '#b45309' }}>⏰ 開催まで3週間以内で、まだ申請していないページ：のこり{urgent}件（目標は開催の3週間前まで）</p>}
      <IndexList rows={rows} />
    </div>
  );
}
