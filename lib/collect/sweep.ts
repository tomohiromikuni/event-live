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

/**
 * 年末年始の先回り（運営者の判断・2026-12：初詣・カウントダウンは「○○ 駐車場」「○○ 初詣 混雑」の検索がいちばん多い時期）。
 * 毎年12月15日以降に1回だけ、参拝者の多い全国の寺社と大都市圏のカウントダウンを名指しで探す（約40通り・約200円）。
 * 見つけた公式ページは、ふつうのまとめ探しより先に読み取る。
 */
const NEW_YEAR_SPOTS: [string, string][] = [
  ['北海道', '北海道神宮'], ['宮城県', '大崎八幡宮'], ['宮城県', '鹽竈神社'], ['茨城県', '笠間稲荷神社'], ['茨城県', '鹿島神宮'], ['栃木県', '日光東照宮'],
  ['埼玉県', '武蔵一宮 氷川神社（大宮）'], ['千葉県', '成田山新勝寺'], ['千葉県', '香取神宮'], ['東京都', '明治神宮'], ['東京都', '浅草寺'], ['東京都', '西新井大師'],
  ['東京都', '高尾山薬王院'], ['東京都', '神田明神'], ['神奈川県', '川崎大師'], ['神奈川県', '鶴岡八幡宮'], ['神奈川県', '寒川神社'], ['神奈川県', '箱根神社'],
  ['長野県', '善光寺'], ['愛知県', '熱田神宮'], ['愛知県', '豊川稲荷'], ['愛知県', '大須観音'], ['三重県', '伊勢神宮'], ['京都府', '伏見稲荷大社'],
  ['京都府', '八坂神社'], ['京都府', '平安神宮'], ['大阪府', '住吉大社'], ['大阪府', '大阪天満宮'], ['兵庫県', '生田神社'], ['兵庫県', '西宮神社'],
  ['奈良県', '春日大社'], ['島根県', '出雲大社'], ['広島県', '厳島神社'], ['福岡県', '太宰府天満宮'], ['福岡県', '宮地嶽神社'], ['福岡県', '筥崎宮'],
  ['大分県', '宇佐神宮'], ['熊本県', '加藤神社'], ['鹿児島県', '霧島神宮'], ['沖縄県', '波上宮'],
];
export async function submitNewYearSweep(): Promise<string | null> {
  const today = todayJST(), year = today.slice(0, 4);
  if (today.slice(5) < '12-15') return null;
  if ((await getSetting('sweep_newyear', '')) === year) return null;
  if ((await getSetting('sweep_batch', '')) !== '') return null; // ほかのまとめ探しの受け取り待ち
  const to = `${Number(year) + 1}-01-15`;
  const targets: Target[] = [
    ...NEW_YEAR_SPOTS.map(([pref, name]) => ({ pref, theme: `${name}の初詣（交通規制・臨時駐車場・参拝の案内）`, from: today, to, max: 2 })),
    ...METRO.map((pref) => ({ pref, theme: '大きなカウントダウン・年越しイベント', from: today, to, max: 4 })),
  ];
  const { budgetYen } = await discoverSettings();
  const est = targets.length * EST_YEN_PER_REQUEST;
  if ((await monthSpend()) + est > budgetYen) { await setSetting('sweep_newyear', year); const m = `年末年始の先回りを送りませんでした：見積もり約${est}円が今月の上限（${budgetYen}円）を超えるため`; await addLog(m); return m; }
  client ??= new Anthropic();
  const batch = await client.messages.batches.create({ requests: targets.map((t, i) => ({ custom_id: `s${i}`, params: searchParams(t) })) });
  await setSetting('sweep_newyear', year);
  await setSetting('sweep_batch', batch.id);
  await setSetting('sweep_bonus', '-1000'); // 見つけたものは、ふつうのまとめ探しより先に読み取る
  await setSetting('sweep_targets', JSON.stringify(targets.map((t) => [t.pref, t.theme])));
  const m = `年末年始（初詣・カウントダウン）の先回りを送りました（${targets.length}通り・見積もり約${est}円・結果は24時間以内）`;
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
  const bonus = Number(await getSetting('sweep_bonus', '0')) || 0; // 年末年始の先回りは先に読み取る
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
        [url, pref, theme, Date.now(), rank + (big ? 0 : 100) + bonus]);
      found += ins.length;
    }
  }
  const yen = costYen(usage, true);
  await addSpend(yen);
  await setSetting('sweep_batch', '');
  await setSetting('sweep_bonus', '0');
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
  const msgs = [await submitMonthlySweep(), await submitNewYearSweep(), await collectSweepResults()].filter(Boolean) as string[];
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
