import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { isAdmin } from '@/lib/admin';
import { one, q } from '@/lib/db';
import { xIntent } from '@/lib/share';

/**
 * メールの「X で投稿する」のリンク先：文面入りの X の投稿画面へ移り、ログイン中の端末なら同時に「投稿済み」にする
 * （運営者の依頼 2026-12：押した時点で済みに）。ログインしていない端末（メールアプリの中のブラウザなど）は移るだけ。
 */
export async function GET(req: Request) {
  const id = Number(new URL(req.url).searchParams.get('id'));
  const row = Number.isInteger(id) && id > 0 ? await one<{ text: string; status: string }>('SELECT text, status FROM sns_posts WHERE id = $1', [id]) : null;
  if (!row) return new NextResponse('見つかりません', { status: 404 });
  if (row.status === 'draft' && (await isAdmin())) {
    const now = Date.now();
    await q("UPDATE sns_posts SET status = 'posted', posted_at = $1, updated_at = $1, error = '' WHERE id = $2 AND status = 'draft'", [now, id]);
    revalidatePath('/admin', 'layout');
  }
  return NextResponse.redirect(xIntent(row.text), { status: 303, headers: { 'Cache-Control': 'no-store' } });
}
