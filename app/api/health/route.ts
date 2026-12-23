import { NextResponse } from 'next/server';
import { q } from '@/lib/db';

export const dynamic = 'force-dynamic';

/** データベースのエラーを種類だけに言いかえる（接続先・ユーザー名などは返さない） */
function kind(e: unknown): string {
  const m = `${(e as { code?: string })?.code ?? ''} ${e instanceof Error ? e.message : String(e)}`;
  if (/quota|exceeded|upgrade your plan|compute time|data transfer/i.test(m)) return 'db_quota'; // データベースの利用枠を使い切った
  if (/password|authentication|28P01|28000|tenant|user not found/i.test(m)) return 'db_auth';
  if (/ENOTFOUND|EAI_AGAIN/i.test(m)) return 'db_host_not_found';
  if (/endpoint|disabled|suspended|paused/i.test(m)) return 'db_endpoint_disabled';
  if (/ECONNREFUSED|ECONNRESET|ETIMEDOUT|timeout|terminated/i.test(m)) return 'db_connection';
  if (/too many|53300|remaining connection/i.test(m)) return 'db_too_many_connections';
  if (/3D000|does not exist/i.test(m)) return 'db_missing';
  if (/53100|disk|size limit|No space/i.test(m)) return 'db_storage_full';
  return 'db_other';
}

/** サイトの点検用：データベースにつながるか（2026-12・サイトが開けなくなったときに原因の種類をすぐ確かめるため） */
export async function GET() {
  const headers = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' };
  if (!process.env.DATABASE_URL && !process.env.POSTGRES_URL && process.env.VERCEL) return NextResponse.json({ ok: false, reason: 'db_url_missing' }, { status: 503, headers });
  try { await q('SELECT 1'); return NextResponse.json({ ok: true }, { headers }); }
  catch (e) {
    const code = String((e as { code?: string })?.code ?? '');
    return NextResponse.json({ ok: false, reason: kind(e), code: /^[0-9A-Z_]{3,20}$/.test(code) ? code : '' }, { status: 503, headers });
  }
}
