import { isAdmin } from '@/lib/admin';
import { FLOOR_ORIGINALS } from '@/lib/floorOriginals';

export const dynamic = 'force-dynamic';

/** 元の図の中継（ログイン中だけ・決まった住所だけ・流すだけで保存しない）。公式サイトが直接の表示を断っている画像と PDF 用 */
export async function GET(req: Request) {
  if (!(await isAdmin())) return new Response('Not found', { status: 404 });
  const u = new URL(req.url).searchParams;
  const list = FLOOR_ORIGINALS[u.get('k') ?? ''];
  const o = Array.isArray(list) ? list[Number(u.get('i'))] : undefined;
  if (!o?.via) return new Response('Not found', { status: 404 });
  const res = await fetch(o.url, { cache: 'no-store', signal: AbortSignal.timeout(20000) }).catch(() => null);
  if (!res?.ok || !res.body) return new Response('Bad gateway', { status: 502 });
  return new Response(res.body, { headers: { 'Content-Type': o.pdf ? 'application/pdf' : 'image/gif', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex' } });
}
