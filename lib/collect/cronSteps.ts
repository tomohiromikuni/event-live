import 'server-only';
import { getSetting, runCollect, setSetting } from './run';
import { discoverSettings, monthSpend, runDiscover } from './discover';
import { q } from '../db';
import { extractorReady } from './extract';
import { dailyFloorYen, runSweepStep, sweepReserveYen } from './sweep';
import { settlePendingCandidates } from './merge';
import { collectProblems, notifyCollectProblems } from '../collectHealth';
import { todayJST } from '../dates';

/**
 * 自動収集の各手順（GitHub Actions の /api/cron/* と、外部の15分ごとの tick の両方から呼ぶ）。
 * GitHub から本番につながらないことがあるため（2026-11 に確認）、tick だけでも全部回るようにしている。
 */
export async function discoverStep(): Promise<{ done: boolean; [k: string]: unknown }> {
  if ((await getSetting('collect_enabled', '0')) !== '1') return { done: true, skipped: '自動収集はOFFです' };
  let sweep = '';
  try {
    const sw = await runSweepStep();
    sweep = sw.message;
    if (!sw.done) return { done: false, sweep };
  } catch (e) {
    return { done: true, error: `まとめ探し：${e instanceof Error ? e.message : String(e)}` };
  }
  const { perDay } = await discoverSettings();
  const day = todayJST();
  const count = (await getSetting('discover_day', '')) === day ? Number(await getSetting('discover_count', '0')) || 0 : 0;
  if (count >= perDay) {
    const fb = await fallbackDiscover().catch((e) => `材料切れのときのAIで探す：${e instanceof Error ? e.message : String(e)}`);
    return { done: true, sweep, skipped: `毎日の追加分：今日の回数（${perDay}回）に達しました`, ...(fb ? { fallback: fb } : {}) };
  }
  await setSetting('discover_day', day);
  await setSetting('discover_count', String(count + 1));
  try {
    const r = await runDiscover();
    return { done: count + 1 >= perDay, sweep, message: r.message };
  } catch (e) {
    return { done: count + 1 >= perDay, sweep, error: e instanceof Error ? e.message : String(e) };
  }
}

/**
 * 材料切れのときだけの AIで探す（2026-12・新しいイベントが何日も0件になることが続いたため）。
 * まとめ探しは月1回・名簿は新着が少ないため、読み取るページが無くなると新規が0件のまま止まって見える。
 * 読み取り待ちのページもまとめ探しの残りも無く、12時間イベントが増えていなければ、2時間に1回・1日4回まで（1回 約5円・1日 約20円まで）
 * 全国の都道府県を、掲載の少ない県から順に探す（`runDiscover({ allPrefs: true })`）。月の上限金額と、16日のまとめ探しの取り置き・毎日の処理の分を残す。
 */
export const FALLBACK_PER_DAY = 4;
async function fallbackDiscover(): Promise<string> {
  const day = todayJST();
  const n = (await getSetting('discover_fb_day', '')) === day ? Number(await getSetting('discover_fb_count', '0')) || 0 : 0;
  if (n >= FALLBACK_PER_DAY || !extractorReady()) return '';
  const last = Number(await getSetting('discover_fb_at', '0')) || 0;
  if (Date.now() - last < 2 * 3600_000) return '';
  if (await getSetting('sweep_batch', '')) return '';
  const [m] = await q<{ queue: number; pages: number; lastNew: string | null }>(`SELECT
    (SELECT COUNT(*)::int FROM sweep_queue WHERE status = 'new') AS queue,
    (SELECT COUNT(*)::int FROM crawl_pages WHERE status = 'pending' AND attempts < 3) AS pages,
    (SELECT MAX(created_at)::text FROM events WHERE is_sample = 0) AS "lastNew"`);
  if ((m?.queue ?? 0) > 0 || (m?.pages ?? 0) > 0) return '';
  if (m?.lastNew && Date.now() - Number(m.lastNew) < 12 * 3600_000) return '';
  const { budgetYen } = await discoverSettings();
  if ((await monthSpend()) + 6 + (await sweepReserveYen()) + dailyFloorYen(budgetYen) > budgetYen) return '';
  await setSetting('discover_fb_day', day);
  await setSetting('discover_fb_count', String(n + 1));
  await setSetting('discover_fb_at', String(Date.now()));
  const r = await runDiscover({ allPrefs: true });
  return `材料切れのためAIで探しました（今日 ${n + 1}／${FALLBACK_PER_DAY}回）：${r.message}`;
}

export async function collectStep() {
  if ((await getSetting('collect_enabled', '0')) !== '1') return { done: true, skipped: '自動収集はOFFです' };
  const r = await runCollect('cron');
  const settled = await settlePendingCandidates().catch(() => null); // 候補はためない：重複はまとめ、それ以外は公開を試す
  return { done: r.done, settled, fetched: r.fetched, extracted: r.extracted, new_candidates: r.new_candidates, published: r.published, created: r.created, errors: r.errors, log: r.log.slice(0, 3).map((l) => l.slice(0, 300)) };
}

/** 止まっていないかの点検（メールは1日1回まで） */
export async function healthStep() {
  const problems = await collectProblems();
  const mailed = await notifyCollectProblems(problems).catch(() => false);
  return { ok: problems.length === 0, problems, mailed };
}
