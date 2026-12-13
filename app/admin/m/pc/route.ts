import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin';

/** スマホでもパソコン版を見るための切り替え（この端末で1日だけ、/admin を開いてもスマホ用へ飛ばさない） */
export async function GET(req: Request) {
  await requireAdmin();
  const url = new URL(req.url);
  const to = url.searchParams.get('to') ?? '/admin';
  const res = NextResponse.redirect(new URL(to.startsWith('/admin') ? to : '/admin', url.origin));
  res.cookies.set('evenow_pc', '1', { path: '/admin', maxAge: 86400, httpOnly: true, sameSite: 'lax', secure: url.protocol === 'https:' });
  return res;
}
