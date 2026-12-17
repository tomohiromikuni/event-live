import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { isAdmin } from '@/lib/admin';
import { q } from '@/lib/db';

/**
 * 「X で投稿する」を押した時点で、その下書きを「投稿済み」にする（運営者の依頼 2026-12：「済」を押し忘れないように）。
 * X のアプリに切り替わっても届くよう、ブラウザからは keepalive で送る。
 */
export async function POST(req: Request) {
  if (!(await isAdmin())) return new NextResponse(null, { status: 404 });
  const id = Number(new URL(req.url).searchParams.get('id'));
  if (!Number.isInteger(id) || id <= 0) return new NextResponse(null, { status: 400 });
  const now = Date.now();
  await q("UPDATE sns_posts SET status = 'posted', posted_at = $1, updated_at = $1, error = '' WHERE id = $2 AND status IN ('draft', 'failed')", [now, id]);
  revalidatePath('/admin', 'layout');
  return new NextResponse(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
}
