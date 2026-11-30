import { NextResponse } from 'next/server';
import { cronAuthorized } from '@/lib/cron';
import { discoverStep } from '@/lib/collect/cronSteps';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** AIで探す（まとめ探し＋毎日の追加分）。GitHub Actions から。外部の15分ごとの tick からも同じ処理を呼ぶ */
export async function POST(req: Request) {
  if (!cronAuthorized(req)) return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });
  return NextResponse.json({ ok: true, ...(await discoverStep()) });
}
