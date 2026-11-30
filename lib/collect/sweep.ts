import 'server-only';
import Anthropic from '@anthropic-ai/sdk';
import { one, q } from '../db';
import { addDays, todayJST } from '../dates';
import { extractorReady } from './extract';
import { getSetting, setSetting } from './run';
import { addLog, addSpend, costYen, discoverSettings, monthSpend, parseRanked, queuePage, searchParams, SEARCH_DAYS, METRO, themeGroupsFor, type Target } from './discover';

/**
 * まとめ探し（月2回）：対象の都道府県 × その地域・季節のテーマのグループ（`themeGroupsFor`・12月なら3つ＝約140通り）を、Message Batches API でまとめて検索する。
 * - バッチは AI の利用料が半額（Web検索の料金は同じ）。結果は最大24時間以内に返る → 次の定期実行で受け取る。
 * - 受け取った公式ページの URL は一覧（sweep_queue）に入れ、定期実行のたびに少しずつ取得して「AI整理待ち」へ（実行時間の上限に収めるため）。
 * - 月の上限金額（管理画面で設定）を超えそうなら送らない。
 */
const DRAIN_PER_CALL = 8; // 1回の呼び出しで取得する公式ページの数
const EST_YEN_PER_REQUEST = 5; // 1件あたりの見積もり（検索3回＋AI）

let client: Anthropic | null = null;

/** まとめ探しの回の印（例：2026-11-b＝11月の後半） */
// 月1回（運営者の判断・2026-11：大きいイベントはまとめサイトの名簿と警察の照合で見つけるので、AIの Web 検索のまとめ探しは抜けを補う程度）
export const sweepKey = (d = todayJST()) => d.slice(0, 7);

async function plan(): Promise<Target[]> {
  // 都道府県 × テーマのグループごとに1回（例：12月はクリスマス・年の瀬・初詣の3回）。期間は今日から6週間
  // 大都市圏は1回で挙げる数を多く（12件・ほかは8件）
  const today = todayJST(), to = addDays(today, SEARCH_DAYS);
  const { prefs } = await discoverSettings();
  return prefs.flatMap((pref) => themeGroupsFor(pref, today).map((g) => ({ pref, theme: g.join('・'), from: today, to, max: METRO.includes(pref) ? 12 : 8 })));
}

/** 今月のまとめ探しを送る（送っていなければ）。上限金額を超えそうなら送らない */
export async function submitMonthlySweep(force = false): Promise<string | null> {
  // 月2回（1〜15日・16日〜月末）。季節の移り変わりに遅れないように
  const month = sweepKey();
  if (!force && (await getSetting('sweep_month', '')) === month) return null;
  if ((await getSetting('sweep_batch', '')) !== '') return null; // 前のバッチの受け取り待ち
  const targets = await plan();
  const { budgetYen } = await discoverSettings();
  const est = targets.length * EST_YEN_PER_REQUEST;
  if ((await monthSpend()) + est > budgetYen) {
    await setSetting('sweep_month', month);
    const m = `まとめ探しを送りませんでした：見積もり約${est}円が今月の上限（${budgetYen}円）を超えるため（対象の都道府県を絞るか、上限を上げてください）`;
    await addLog(m);
    return m;
  }
  client ??= new Anthropic();
  const batch = await client.messages.batches.create({
    requests: targets.map((t, i) => ({ custom_id: `s${i}`, params: searchParams(t) })),
  });
  await setSetting('sweep_month', month);
  await setSetting('sweep_batch', batch.id);
  await setSetting('sweep_targets', JSON.stringify(targets.map((t) => [t.pref, t.theme])));
  const m = `まとめ探しを送りました（${targets.length}通り・見積もり約${est}円・結果は24時間以内）`;
  await addLog(m);
  return m;
}

/** 送ったまとめ探しが終わっていれば受け取り、見つけた URL を一覧に入れる */
export async function collectSweepResults(): Promise<string | null> {
  const id = await getSetting('sweep_batch', '');
  if (!id) return null;
  client ??= new Anthropic();
  const b = await client.messages.batches.retrieve(id);
  if (b.processing_status !== 'ended') return `まとめ探しの結果待ち（処理中 ${b.request_counts.processing}件）`;
  const targets = JSON.parse(await getSetting('sweep_targets', '[]')) as [string, string][];
  const usage = { searches: 0, input: 0, output: 0 };
  let found = 0, failed = 0;
  for await (const r of await client.messages.batches.results(id)) {
    if (r.result.type !== 'succeeded') { failed++; continue; }
    const msg = r.result.message;
    usage.input += msg.usage.input_tokens + (msg.usage.cache_read_input_tokens ?? 0);
    usage.output += msg.usage.output_tokens;
    usage.searches += (msg.usage as { server_tool_use?: { web_search_requests?: number } }).server_tool_use?.web_search_requests ?? 0;
    const [pref, theme] = targets[Number(r.custom_id.slice(1))] ?? ['', ''];
    // AI は大きい順に挙げる → 「大」は順位のまま、「中」は100を足して、全国の「大」をすべて取得してから「中」へ
    for (const [rank, { url, big }] of parseRanked(msg.content).entries()) {
      const ins = await q(`INSERT INTO sweep_queue (url, pref, theme, status, found_at, rank) VALUES ($1, $2, $3, 'new', $4, $5) ON CONFLICT (url) DO NOTHING RETURNING url`,
        [url, pref, theme, Date.now(), rank + (big ? 0 : 100)]);
      found += ins.length;
    }
  }
  const yen = costYen(usage, true);
  await addSpend(yen);
  await setSetting('sweep_batch', '');
  const m = `まとめ探しの結果：公式ページ ${found}件を発見${failed ? `（失敗 ${failed}件）` : ''}・検索${usage.searches}回・約${Math.round(yen)}円`;
  await addLog(m);
  return m;
}

/** 一覧の URL を少しずつ取得して「AI整理待ち」へ。残りがあれば false */
export async function drainSweepQueue(): Promise<{ done: boolean; queued: number }> {
  // 大きい順（rank）→ 同じなら大都市圏から
  const rows = await q<{ url: string }>(`SELECT url FROM sweep_queue WHERE status = 'new'
    ORDER BY rank, (pref IN (${METRO.map((_, i) => `$${i + 2}`).join(', ')})) DESC, found_at LIMIT $1`, [DRAIN_PER_CALL, ...METRO]);
  let queued = 0;
  for (const r of rows) {
    const res = await queuePage(r.url).catch(() => 'blocked' as const);
    if (res === 'queued') queued++;
    await q('UPDATE sweep_queue SET status = $1 WHERE url = $2', [res, r.url]);
  }
  const left = await one<{ n: number }>("SELECT COUNT(*)::int AS n FROM sweep_queue WHERE status = 'new'");
  return { done: (left?.n ?? 0) === 0, queued };
}

/** 定期実行の1回分：①今月分を送る ②終わっていれば受け取る ③一覧を少しずつ取得。まだ作業があれば done:false */
export async function runSweepStep() {
  if (!extractorReady()) return { done: true, message: 'ANTHROPIC_API_KEY が未設定' };
  const msgs = [await submitMonthlySweep(), await collectSweepResults()].filter(Boolean) as string[];
  const d = await drainSweepQueue();
  if (d.queued) msgs.push(`公式ページ ${d.queued}件をAI整理待ちへ`);
  return { done: d.done, message: msgs.join(' ／ ') || '作業なし' };
}

export async function sweepStatus() {
  const [counts] = await q<{ new: number; queued: number; other: number }>(`SELECT
    COUNT(*) FILTER (WHERE status = 'new')::int AS new, COUNT(*) FILTER (WHERE status = 'queued')::int AS queued,
    COUNT(*) FILTER (WHERE status NOT IN ('new', 'queued'))::int AS other FROM sweep_queue`);
  return { month: await getSetting('sweep_month', ''), pending: !!(await getSetting('sweep_batch', '')), ...counts, spend: await monthSpend() };
}
