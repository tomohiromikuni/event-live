import { NextResponse } from 'next/server';
import { cronAuthorized } from '@/lib/cron';
import { collectProblems, notifyCollectProblems } from '@/lib/collectHealth';

export const dynamic = 'force-dynamic';

/** 自動収集の点検（毎日の自動収集の最後に呼ぶ）。問題があれば ok:false（GitHub の実行が「失敗」になり、持ち主にメールが届く） */
export async function POST(req: Request) {
  if (!cronAuthorized(req)) return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });
  const problems = await collectProblems();
  const mailed = await notifyCollectProblems(problems).catch(() => false);
  return NextResponse.json({ ok: problems.length === 0, problems, mailed });
}
