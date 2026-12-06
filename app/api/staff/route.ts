import { NextResponse } from 'next/server';
import { eventForToken, saveStaffReport } from '@/lib/fieldStaff';

export const dynamic = 'force-dynamic';

/** 公認ページの現地スタッフの入力（スタッフ用リンクの文字列で確かめる。ログインなし） */
export async function POST(req: Request) {
  const b = await req.json().catch(() => null) as { token?: unknown; spotId?: unknown; level?: unknown; queue?: unknown; guide?: unknown } | null;
  if (!b || typeof b.token !== 'string' || typeof b.spotId !== 'number' || typeof b.level !== 'string') {
    return NextResponse.json({ ok: false, error: 'リクエストが不正です' }, { status: 400 });
  }
  const e = await eventForToken(b.token);
  if (!e) return NextResponse.json({ ok: false, error: 'このリンクは使えません（作り直されたか、イベントが終了しています）' }, { status: 403 });
  const res = await saveStaffReport(e, { spotId: b.spotId, level: b.level, queue: typeof b.queue === 'string' ? b.queue : '', guide: typeof b.guide === 'string' ? b.guide : '' });
  // 公開ページの自動更新の短いキャッシュを捨てて、すぐ反映されるようにする
  if (res.ok) (globalThis as { __liveCache?: Map<number, unknown> }).__liveCache?.delete(e.id);
  return NextResponse.json(res, { status: res.ok ? 201 : 400, headers: { 'Cache-Control': 'no-store' } });
}
