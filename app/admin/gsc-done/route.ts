import { NextResponse } from 'next/server';
import { isAdmin } from '@/lib/admin';
import { markGscRequested } from '@/lib/gscDone';

/**
 * 「📋 コピー」「🔎 検査を開く」を押したページを「済み」にする（運営者の依頼 2026-12）。
 * Search Console に切り替わっても届くよう、ブラウザからは keepalive で送る（x-done と同じ）。
 */
export async function POST(req: Request) {
  if (!(await isAdmin())) return new NextResponse(null, { status: 404 });
  const slug = (new URL(req.url).searchParams.get('slug') ?? '').slice(0, 100);
  if (!slug) return new NextResponse(null, { status: 400 });
  await markGscRequested(slug);
  return new NextResponse(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
}
