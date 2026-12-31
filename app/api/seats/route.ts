import { NextResponse } from 'next/server';
import { postSeat } from '@/lib/seatStore';

/** 席からの見え方：{ eventId, area, side, depth, see, tags }（終演後から3日間・1人1つ・送り直すと書きかえ） */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b || !Number.isInteger(b.eventId)) return NextResponse.json({ ok: false, error: '投稿できませんでした' }, { status: 400 });
  const r = await postSeat({ eventId: b.eventId as number, area: b.area, side: b.side, depth: b.depth, see: b.see, tags: b.tags });
  return NextResponse.json(r, { status: r.ok ? 201 : 400 });
}
