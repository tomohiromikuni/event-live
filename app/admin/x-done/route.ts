import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { isAdmin } from '@/lib/admin';
import { q } from '@/lib/db';
import { markAgainOnX, markLiveOnX } from '@/lib/sns/compose';

/**
 * 「X で投稿する」を押した時点で、その下書きを「投稿済み」にする（運営者の依頼 2026-12：「済」を押し忘れないように）。
 * X のアプリに切り替わっても届くよう、ブラウザからは keepalive で送る。
 */
export async function POST(req: Request) {
  if (!(await isAdmin())) return new NextResponse(null, { status: 404 });
  const sp = new URL(req.url).searchParams;
  // スマホの「今日の投稿」から出したとき（下書きの無いもの・2026-12-31）
  const event = Number(sp.get('event'));
  if (Number.isInteger(event) && event > 0) {
    if (sp.get('again')) await markAgainOnX(event, (await req.text().catch(() => '')).slice(0, 600));
    else await markLiveOnX(event, Number(sp.get('seen')) || 0);
    revalidatePath('/admin', 'layout');
    return new NextResponse(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  }
  const id = Number(sp.get('id'));
  if (!Number.isInteger(id) || id <= 0) return new NextResponse(null, { status: 400 });
  const now = Date.now();
  await q("UPDATE sns_posts SET status = 'posted', posted_at = $1, updated_at = $1, error = '' WHERE id = $2 AND status IN ('draft', 'failed')", [now, id]);
  revalidatePath('/admin', 'layout');
  return new NextResponse(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
}
