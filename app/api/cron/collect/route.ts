import { NextResponse } from 'next/server';
import { cronAuthorized } from '@/lib/cron';
import { collectStep } from '@/lib/collect/cronSteps';

export const dynamic = 'force-dynamic';
export const maxDuration = 60; // 1回の実行時間の上限（秒）。処理が残れば done:false を返し、次の呼び出しで続ける

/** 自動収集（毎日・GitHub Actions から。外部の15分ごとの tick からも同じ処理を呼ぶ） */
export async function POST(req: Request) {
  if (!cronAuthorized(req)) return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });
  return NextResponse.json({ ok: true, ...(await collectStep()) });
}
