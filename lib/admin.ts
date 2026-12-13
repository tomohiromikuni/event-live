import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';

/**
 * 簡易管理者認証（プロトタイプ用）。
 * 本番では管理者アカウント（Supabase Auth / Auth.js 等）＋権限管理に置き換える。
 */
const COOKIE = 'evl_admin';
// 一度ログインしたら、その端末はずっとログインのまま（運営者の依頼 2026-12）。ブラウザが覚えられる最長の約400日にし、
// 管理画面を開くたびに残りが1年を切っていれば延ばす（/admin/renew）。使わない端末は「ログアウト」で消す。
const TTL_MS = 400 * 86400_000;
const RENEW_BEFORE_MS = 365 * 86400_000;

/** 本番環境では ADMIN_PASSWORD が未設定だと管理画面にログインできない（初期パスワードでの公開を防ぐ） */
export function adminPassword(): string | null {
  if (process.env.ADMIN_PASSWORD) return process.env.ADMIN_PASSWORD;
  return process.env.NODE_ENV === 'production' && process.env.VERCEL ? null : 'admin';
}
function secret() {
  return process.env.ADMIN_SECRET || 'dev-secret:' + (adminPassword() ?? '');
}
function sign(exp: number) {
  return createHmac('sha256', secret()).update(`admin:${exp}`).digest('hex');
}

export async function isAdmin(): Promise<boolean> {
  if (adminPassword() === null) return false;
  const v = (await cookies()).get(COOKIE)?.value;
  if (!v) return false;
  const [expStr, sig] = v.split('.');
  const exp = Number(expStr);
  if (!exp || exp < Date.now() || !sig) return false;
  const expected = Buffer.from(sign(exp));
  const got = Buffer.from(sig);
  return expected.length === got.length && timingSafeEqual(expected, got);
}

/** ログインしていなければ「ページが見つかりません」を返す（管理画面の存在を知らせない） */
export async function requireAdmin() {
  if (!(await isAdmin())) notFound();
}

export async function startSession() {
  const exp = Date.now() + TTL_MS;
  // lax：メールやホーム画面のブックマークから開いてもログインのまま（strict だと別のアプリから開いたときに送られず「ページが見つかりません」になる）
  (await cookies()).set(COOKIE, `${exp}.${sign(exp)}`, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: TTL_MS / 1000, secure: process.env.NODE_ENV === 'production' });
}

/** ログイン中で、残りが1年を切っていれば延ばす（ずっとログインのまま） */
export async function renewSession(): Promise<boolean> {
  if (!(await isAdmin())) return false;
  const exp = Number((await cookies()).get(COOKIE)?.value.split('.')[0]);
  if (exp - Date.now() < RENEW_BEFORE_MS) await startSession();
  return true;
}

export async function endSession() {
  (await cookies()).delete(COOKIE);
}
