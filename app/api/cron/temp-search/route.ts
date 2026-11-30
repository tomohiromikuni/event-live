import { NextResponse } from 'next/server';
import { cronAuthorized } from '@/lib/cron';
import { searchTempPending } from '@/lib/automap';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** 1時間ごと：臨時駐車場・仮設トイレの案内を、自治体・主催者などのページから Web 検索で探す（1回1件・月の上限金額の中） */
export async function POST(req: Request) {
  if (!cronAuthorized(req)) return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });
  const r = await searchTempPending();
  return NextResponse.json({ ok: true, done: !r, result: r });
}
