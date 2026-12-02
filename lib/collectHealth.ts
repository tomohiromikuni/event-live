import 'server-only';
import { one } from './db';
import { discoverSettings, monthSpend } from './collect/discover';
import { getSetting, setSetting } from './collect/run';
import { extractorReady } from './collect/extract';
import { SITE_NAME, siteUrl } from './site';

/**
 * 自動収集が止まっていないかの点検（運営者の依頼：予算・エラーなどで止まったら知らせる）。
 * 問題があれば ①管理画面の上部に赤く出す ②毎日の自動収集の最後に点検し、GitHub の実行を「失敗」にする（GitHub から持ち主にメールが届く）
 * ③メールの設定（RESEND_API_KEY・CONTACT_EMAIL）があれば、1日1回までメールでも知らせる。
 */
export async function collectProblems(): Promise<string[]> {
  const out: string[] = [];
  const day = 86400_000, now = Date.now();
  if ((await getSetting('collect_enabled', '0')) !== '1') out.push('自動収集がOFFになっています（管理画面「収集した候補」の設定）');
  if (!extractorReady()) out.push('AIのキー（ANTHROPIC_API_KEY）が未設定のため、読み取りができません');
  const { budgetYen } = await discoverSettings();
  const spend = await monthSpend();
  if (spend >= budgetYen) out.push(`今月のAIの上限金額（${budgetYen}円）に達したため、AIを使う処理（探す・読み取り・翻訳・ガイドマップ）が止まっています（使用額 約${Math.round(spend)}円）`);
  else if (spend >= budgetYen * 0.9) out.push(`今月のAIの使用額が上限の9割を超えました（約${Math.round(spend)}円／${budgetYen}円）。もうすぐ止まります`);
  const last = await one<{ started_at: number; finished_at: number; errors: number; extracted: number; log: string }>(
    "SELECT started_at, finished_at, errors, extracted, log FROM crawl_runs WHERE trigger = 'cron' ORDER BY id DESC LIMIT 1");
  if (!last) out.push('自動収集がまだ一度も動いていません');
  else {
    if (now - Number(last.started_at) > 2 * day) out.push(`自動収集が${Math.floor((now - Number(last.started_at)) / day)}日間動いていません（GitHub の定期実行を確認してください）`);
    // Anthropic のクレジット残高が無いときは、原因と直し方をはっきり書く
    if (/credit balance is too low/i.test(last.log || '')) out.push('Anthropic のクレジット残高が足りないため、AI の処理が止まっています。Anthropic のコンソール（console.anthropic.com）の「Plans & Billing」でクレジットを追加してください');
    else if (last.errors > 0 && last.extracted === 0) out.push(`前回の自動収集でエラーが出て、1件も読み取れませんでした（エラー ${last.errors}件）：${(last.log || '').split('\n').find((l) => /失敗|エラー|error/i.test(l))?.slice(0, 120) ?? ''}`);
  }
  // 最後にうまく動いた実行より後の失敗だけを数える（直ったあとも古い失敗で警告が残らないように）
  const recent = await one<{ n: number }>(`SELECT COUNT(*)::int AS n FROM crawl_runs WHERE started_at >= $1 AND errors > 0 AND extracted = 0
    AND started_at > COALESCE((SELECT MAX(started_at) FROM crawl_runs WHERE errors = 0 OR extracted > 0), 0)`, [now - 3 * day]);
  if ((recent?.n ?? 0) >= 3) out.push('この3日間、エラーで読み取れない実行が続いています');
  return out;
}

/** 問題があればメールで知らせる（設定があるときだけ・同じ日には1回まで） */
export async function notifyCollectProblems(problems: string[]): Promise<boolean> {
  const to = process.env.CONTACT_EMAIL, key = process.env.RESEND_API_KEY;
  if (!problems.length || !to || !key) return false;
  const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
  if ((await getSetting('collect_alert_day', '')) === today) return false;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: process.env.CONTACT_FROM || `${SITE_NAME} <onboarding@resend.dev>`, to: [to],
      subject: `【${SITE_NAME}】自動収集が止まっています（${problems.length}件）`,
      text: `${problems.map((p) => `・${p}`).join('\n')}\n\n管理画面：${siteUrl()}/admin/collect`,
    }),
    signal: AbortSignal.timeout(15000),
  }).catch(() => null);
  if (res?.ok) await setSetting('collect_alert_day', today);
  return !!res?.ok;
}

