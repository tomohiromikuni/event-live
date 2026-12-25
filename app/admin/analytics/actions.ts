'use server';
import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/admin';
import { q } from '@/lib/db';
import { addDays, todayJST } from '@/lib/dates';
import { extractorReady } from '@/lib/collect/extract';
import { addLog, addSpend, costYen, discoverSettings, monthSpend, queuePage, searchOfficialPages } from '@/lib/collect/discover';
import { notTarget } from '@/lib/collect/publish';
import { findMust, mustKey, newYearTheme } from '@/lib/collect/sweep';

/**
 * 「探されたのに載っていない言葉」を AI の Web 検索で探して、見つけた公式ページを自動収集の「AI整理待ち」へ（運営者の依頼 2026-12）。
 * 1回 約5円・月の上限金額の内側。同じ言葉は1回だけ（search_lookups）。掲載されるかは、ふだんの自動公開の決まりどおり。
 */
export async function lookupQuery(f: FormData) {
  await requireAdmin();
  const query = String(f.get('query') ?? '').trim().slice(0, 60);
  if (!query || !extractorReady()) return;
  const done = await q('SELECT 1 FROM search_lookups WHERE query = $1', [query]);
  if (done.length) return;
  const { budgetYen } = await discoverSettings();
  if ((await monthSpend()) + 8 > budgetYen) { await addLog(`「${query}」を探せませんでした（今月の上限金額に近いため）`); revalidatePath('/admin/analytics'); return; }
  await q('INSERT INTO search_lookups (query, at, found) VALUES ($1, $2, 0) ON CONFLICT (query) DO NOTHING', [query, Date.now()]);
  if (notTarget(query)) { await q('UPDATE search_lookups SET found = -1 WHERE query = $1', [query]); revalidatePath('/admin/analytics'); return; }
  const today = todayJST();
  try {
    const { urls, usage } = await searchOfficialPages({ pref: '日本国内', theme: query, from: today, to: addDays(today, 90), max: 2 });
    await addSpend(costYen(usage));
    let queued = 0;
    for (const url of urls.slice(0, 3)) if ((await queuePage(url)) === 'queued') queued++;
    await q('UPDATE search_lookups SET found = $1 WHERE query = $2', [urls.length, query]);
    await addLog(`検索で探された「${query}」：公式ページ ${urls.length}件を発見 → ${queued}件をAI整理待ちへ・約${Math.round(costYen(usage))}円`);
  } catch (e) {
    await addLog(`検索で探された「${query}」を探せませんでした：${e instanceof Error ? e.message : e}`);
  }
  revalidatePath('/admin/analytics');
}

/**
 * 必ず載せたい名所・全国の有名なイベント（まだ掲載していないもの）を、名前と都道府県を指定して AI の Web 検索で探し、公式ページを自動収集の「AI整理待ち」へ
 * （管理画面のホーム・運営者の依頼 2026-12：初詣に向けてページを充実）。1回 約5円・月の上限金額の内側・同じ名所は1回だけ（search_lookups の「初詣:」）。
 */
export async function lookupNewYear(f: FormData) {
  await requireAdmin();
  const pref = String(f.get('pref') ?? '').slice(0, 10), name = String(f.get('name') ?? '').slice(0, 60), what = String(f.get('what') ?? '').slice(0, 60);
  if (!pref || !name || !extractorReady()) return;
  const m = findMust(pref, name, what);
  if (!m) return; // 探す時期が終わった
  const key = mustKey(m);
  if ((await q('SELECT 1 FROM search_lookups WHERE query = $1', [key])).length) return;
  const { budgetYen } = await discoverSettings();
  if ((await monthSpend()) + 8 > budgetYen) { await addLog(`「${name}」を探せませんでした（今月の上限金額に近いため）`); revalidatePath('/admin'); return; }
  await q('INSERT INTO search_lookups (query, at, found) VALUES ($1, $2, 0) ON CONFLICT (query) DO NOTHING', [key, Date.now()]);
  const today = todayJST();
  try {
    const { urls, usage } = await searchOfficialPages({ pref, theme: newYearTheme(name, m.what), from: m.from > today ? m.from : today, to: m.to, max: 2 });
    await addSpend(costYen(usage));
    let queued = 0;
    for (const url of urls.slice(0, 3)) if ((await queuePage(url)) === 'queued') queued++;
    await q('UPDATE search_lookups SET found = $1 WHERE query = $2', [urls.length, key]);
    await addLog(`名所・有名なイベント「${name}」（${pref}）：公式ページ ${urls.length}件を発見 → ${queued}件をAI整理待ちへ・約${Math.round(costYen(usage))}円`);
  } catch (e) {
    await addLog(`名所・有名なイベント「${name}」を探せませんでした：${e instanceof Error ? e.message : e}`);
  }
  revalidatePath('/admin');
}

/**
 * 大きいのにまだ載っていないイベント（警察のお知らせ・名簿の「大」）を、名前と都道府県を指定して探し、自動収集の「AI整理待ち」へ
 * （管理画面のホーム・2026-12）。1回 約5円・月の上限の内側・同じものは1日1回まで。前に読んだページでも読み直す。
 */
export async function lookupBig(f: FormData) {
  await requireAdmin();
  const pref = String(f.get('pref') ?? '').slice(0, 10), name = String(f.get('name') ?? '').slice(0, 80), place = String(f.get('place') ?? '').slice(0, 40);
  const end = String(f.get('end') ?? '').slice(0, 10);
  if (!pref || !name || !extractorReady()) return;
  const key = `大:${pref}:${name}:${todayJST()}`;
  if ((await q('SELECT 1 FROM search_lookups WHERE query = $1', [key])).length) return;
  const { budgetYen } = await discoverSettings();
  if ((await monthSpend()) + 8 > budgetYen) { await addLog(`「${name}」を探せませんでした（今月の上限金額に近いため）`); revalidatePath('/admin'); return; }
  await q('INSERT INTO search_lookups (query, at, found) VALUES ($1, $2, 0) ON CONFLICT (query) DO NOTHING', [key, Date.now()]);
  try {
    const today = todayJST();
    const { urls, usage } = await searchOfficialPages({ pref, theme: `${name}${place ? `（${place}）` : ''}`, from: today, to: end || addDays(today, 30), max: 2 });
    await addSpend(costYen(usage));
    let queued = 0;
    for (const url of urls.slice(0, 3)) if ((await queuePage(url, true)) === 'queued') queued++;
    await q('UPDATE search_lookups SET found = $1 WHERE query = $2', [urls.length, key]);
    await addLog(`大きいイベント「${name}」（${pref}）：公式ページ ${urls.length}件を発見 → ${queued}件をAI整理待ちへ・約${Math.round(costYen(usage))}円`);
  } catch (e) {
    await addLog(`大きいイベント「${name}」を探せませんでした：${e instanceof Error ? e.message : e}`);
  }
  revalidatePath('/admin');
}
