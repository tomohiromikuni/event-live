import { NextResponse } from 'next/server';
import { renewSession } from '@/lib/admin';

/** 管理画面を開いたときに呼ぶ：ログインの期限を延ばす（ずっとログインのまま・運営者の依頼 2026-12） */
export async function POST() {
  const ok = await renewSession();
  return new NextResponse(null, { status: ok ? 204 : 404, headers: { 'Cache-Control': 'no-store' } });
}
