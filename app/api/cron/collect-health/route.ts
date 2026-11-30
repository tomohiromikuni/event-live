import { NextResponse } from 'next/server';
import { cronAuthorized } from '@/lib/cron';
import { healthStep } from '@/lib/collect/cronSteps';

export const dynamic = 'force-dynamic';

/** 自動収集が止まっていないかの点検 */
export async function POST(req: Request) {
  if (!cronAuthorized(req)) return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });
  return NextResponse.json(await healthStep());
}
