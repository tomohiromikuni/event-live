import 'server-only';
import { getSetting, runCollect, setSetting } from './run';
import { discoverSettings, runDiscover } from './discover';
import { runSweepStep } from './sweep';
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
    // 新しいイベントが無い時期は、無理に探さない（運営者の判断 2026-12：混むイベントが無いときの検索はむだなお金。前の「材料切れのときの AIで探す」はやめた）
    return { done: true, sweep, skipped: `毎日の追加分：今日の回数（${perDay}回）に達しました` };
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
