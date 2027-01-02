import { after, NextResponse } from 'next/server';
import { liveAlert } from '@/lib/sns/notify';
import { createReport, undoReport } from '@/lib/posting';

export async function POST(req: Request) {
  const body = await req.json().catch(() => null) as { spotId?: unknown; value?: unknown; sex?: unknown } | null;
  if (!body || typeof body.spotId !== 'number' || typeof body.value !== 'string') {
    return NextResponse.json({ ok: false, error: 'リクエストが不正です' }, { status: 400 });
  }
  const res = await createReport(body.spotId, body.value, body.sex);
  // 現地情報の短いキャッシュを捨てて、次の自動更新ですぐ反映されるようにする
  if (res.ok) (globalThis as { __liveCache?: Map<number, unknown> }).__liveCache?.delete(res.report.event_id);
  if (res.ok && res.report.level === 3) { const id = res.report.event_id; after(() => liveAlert(id)); } // 長い列・満車：すぐ X の下書きを作る
  return NextResponse.json(res, { status: res.ok ? 201 : 429 });
}

/** お礼の画面の「取り消す」（自分の投稿だけ） */
export async function DELETE(req: Request) {
  const b = (await req.json().catch(() => null)) as { id?: unknown } | null;
  const ev = typeof b?.id === 'number' ? await undoReport(b.id) : null;
  if (ev) (globalThis as { __liveCache?: Map<number, unknown> }).__liveCache?.delete(ev);
  if (ev) after(() => liveAlert(ev, true));
  return NextResponse.json({ ok: !!ev }, { status: ev ? 200 : 400 });
}
