import { NextResponse, type NextRequest } from 'next/server';
import { DROPPED_LANG_RE, LANG_PATH_RE } from '@/lib/langPath';

/**
 * 管理画面の入り口を、推測されにくい URL に分ける。
 * - 環境変数 ADMIN_ENTRY_PATH（例: "k3f9-x2q7-..."）を設定すると、/<ADMIN_ENTRY_PATH> でだけログイン画面を開ける。
 * - そのとき /admin-login を直接開くと「ページが見つかりません」になる。
 * - 未設定のとき（ローカル開発など）は従来どおり /admin-login でログインできる。
 * 値はリポジトリに書かず、Vercel の環境変数にだけ置く。
 */
function entryPath() {
  return (process.env.ADMIN_ENTRY_PATH || '').trim().replace(/^\/+|\/+$/g, '');
}

/**
 * 外国語版（/en・/zh・/zh-tw・/ko・/vi）かどうかと、いまのパスをページに伝える（<html lang>・言語の切り替えリンクに使う）。
 * 中国語・韓国語のページは英語版のページ（app/(site)/en/…）を同じ作りで使う（中で言語を切り替える）。
 */
function withLang(req: NextRequest) {
  const h = new Headers(req.headers);
  const path = req.nextUrl.pathname;
  // やめた言語のページは日本語の同じページへ（恒久的な転送）
  const dropped = path.match(DROPPED_LANG_RE);
  if (dropped) { const url = req.nextUrl.clone(); url.pathname = path.slice(dropped[0].length) || '/'; return NextResponse.redirect(url, 301); }
  const m = path.match(LANG_PATH_RE);
  h.set('x-evenow-lang', m ? m[1] : 'ja');
  h.set('x-evenow-path', path);
  if (m && m[1] !== 'en') {
    const url = req.nextUrl.clone();
    url.pathname = `/en${path.slice(m[0].length)}`;
    return NextResponse.rewrite(url, { request: { headers: h } });
  }
  return NextResponse.next({ request: { headers: h } });
}

/**
 * IndexNow の鍵のファイル：https://www.evenow.jp/<INDEXNOW_KEY>.txt で鍵そのものを返す（IndexNow の決まり）。
 * 鍵が未設定・形式違いなら何もしない（ふつうのページとして扱う＝404）。
 */
function indexNowKeyFile(req: NextRequest) {
  const key = (process.env.INDEXNOW_KEY || '').trim();
  if (!/^[A-Za-z0-9-]{8,128}$/.test(key) || req.nextUrl.pathname !== `/${key}.txt`) return null;
  return new NextResponse(key, { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
}

export function middleware(req: NextRequest) {
  const keyFile = indexNowKeyFile(req);
  if (keyFile) return keyFile;
  const entry = entryPath();
  if (!entry) return withLang(req);
  // 日本語などを含む値でも一致するよう、URLの文字をもとに戻して比べる（末尾の / も無視）
  let pathname = req.nextUrl.pathname;
  try { pathname = decodeURIComponent(pathname); } catch { /* そのまま */ }
  if (pathname.length > 1) pathname = pathname.replace(/\/+$/, '');

  if (pathname === `/${entry}`) {
    const url = req.nextUrl.clone();
    url.pathname = '/admin-login';
    const res = NextResponse.rewrite(url);
    res.headers.set('X-Robots-Tag', 'noindex, nofollow');
    res.headers.set('Cache-Control', 'no-store');
    return res;
  }
  if (pathname === '/admin-login') {
    // 存在しないページと同じ表示（404）にする
    const url = req.nextUrl.clone();
    url.pathname = '/__not-found';
    return NextResponse.rewrite(url);
  }
  return withLang(req);
}

export const config = {
  // 画像・JS などの静的ファイルと API 以外の全ページで判定する（入り口の URL はどんな文字列でもよいため）
  matcher: ['/((?!_next/|api/|og/|icon|apple-icon|og\\.png|robots\\.txt|sitemap\\.xml).*)'],
};
