import { after, NextResponse } from 'next/server';
import { eventForToken } from '@/lib/fieldStaff';
import { currentNotices, mailNotice, saveNotice, undoNotice } from '@/lib/orgNotice';

export const dynamic = 'force-dynamic';

/** 公認ページの「主催者からのお知らせ」（責任者用リンクだけ。スタッフ用リンクでは出せない） */
export async function POST(req: Request) {
  const headers = { 'Cache-Control': 'no-store' };
  const b = await req.json().catch(() => null) as Record<string, unknown> | null;
  if (!b || typeof b.token !== 'string') return NextResponse.json({ ok: false, error: 'リクエストが不正です' }, { status: 400, headers });
  const e = await eventForToken(b.token);
  if (!e?.lead) return NextResponse.json({ ok: false, error: 'このリンクではお知らせを出せません（責任者用のリンクが必要です）' }, { status: 403, headers });
  if (typeof b.undo === 'number') await undoNotice(e.id, b.undo);
  else {
    const r = await saveNotice(e, b);
    if (!r.ok) return NextResponse.json(r, { status: 400, headers });
    after(() => mailNotice(e, b).catch(() => {}));
  }
  (globalThis as { __liveCache?: Map<number, unknown> }).__liveCache?.delete(e.id); // すぐ反映されるようにする
  return NextResponse.json({ ok: true, notices: await currentNotices(e.id) }, { headers });
}
