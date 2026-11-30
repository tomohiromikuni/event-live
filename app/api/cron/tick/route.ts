import { NextResponse } from 'next/server';
import { cronAuthorized } from '@/lib/cron';
import { runSnsCron } from '@/lib/sns/auto';
import { notifySnsDrafts } from '@/lib/sns/notify';
import { autoMapPending, retryOsmPending, searchTempPending } from '@/lib/automap';
import { translatePending } from '@/lib/translate';
import { pingIndexNow } from '@/lib/indexnow';
import { getSetting, setSetting } from '@/lib/collect/run';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * 15分ごとに外から1回呼ぶだけの定期実行（GitHub Actions の予定実行は実際には数時間に1回しか動かないため）。
 * 毎回：X の下書き作成・自動投稿（前日・当日・現地の混雑は時刻が大事）。
 * そのあと、重い処理を1回に1つだけ（60秒の制限に収めるため）。前回からの間隔がいちばん過ぎているものから順に。
 */
const JOBS: { key: string; everyMin: number; run: () => Promise<unknown> }[] = [
  { key: 'automap', everyMin: 20, run: () => autoMapPending(1) },
  { key: 'temp_search', everyMin: 30, run: () => searchTempPending() },
  { key: 'translate', everyMin: 30, run: () => translatePending(3) },
  { key: 'osm_retry', everyMin: 60, run: () => retryOsmPending(1) },
  { key: 'indexnow', everyMin: 60, run: () => pingIndexNow() },
];

export async function POST(req: Request) {
  if (!cronAuthorized(req)) return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });
  // ?status=1：動かさずに、各処理を最後に動かした時刻（日本時間）だけを返す（点検用）
  if (new URL(req.url).searchParams.get('status')) {
    const last: Record<string, string> = {};
    for (const j of JOBS) {
      const t = Number(await getSetting(`tick_last_${j.key}`, '0')) || 0;
      last[j.key] = t ? new Date(t + 9 * 3600_000).toISOString().slice(0, 16).replace('T', ' ') : 'まだ';
    }
    return NextResponse.json({ ok: true, last, mail: !!(process.env.RESEND_API_KEY && process.env.CONTACT_EMAIL) });
  }
  const out: Record<string, unknown> = {};
  try { out.sns = await runSnsCron(); } catch (e) { out.sns = { error: e instanceof Error ? e.message : String(e) }; }
  try { const m = await notifySnsDrafts(); if (m) out.snsMail = m; } catch { /* 知らせは無くてもよい */ }
  const now = Date.now();
  // 間隔を過ぎている処理のうち、いちばん待っているもの
  let pick: (typeof JOBS)[number] | null = null, overdue = 0;
  for (const j of JOBS) {
    const last = Number(await getSetting(`tick_last_${j.key}`, '0')) || 0;
    const late = now - last - j.everyMin * 60_000;
    if (late >= 0 && late >= overdue) { pick = j; overdue = late; }
  }
  if (pick) {
    await setSetting(`tick_last_${pick.key}`, String(now)); // 失敗しても同じ処理で止まり続けないよう、先に記録
    try { out[pick.key] = await pick.run(); } catch (e) { out[pick.key] = { error: e instanceof Error ? e.message : String(e) }; }
  }
  return NextResponse.json({ ok: true, job: pick?.key ?? null, ...out });
}
export const GET = POST;
