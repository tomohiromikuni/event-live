import 'server-only';
import { cookies, headers } from 'next/headers';
import { isAdmin } from './admin';

/**
 * 運営者・確認用の閲覧を数えない（運営者の依頼：純粋な利用者の閲覧数を見たい）。
 * - 管理画面にログインした端末には「この端末は数えない」の印（Cookie・1年）を付ける。ログアウトしても残る
 * - 管理画面の「この端末の閲覧を数えない」からも付け外しできる
 * - 確認用の自動テスト（撮影など）は User-Agent に EvenowCheck を付けて数えない
 * 閲覧数・見た人の数・検索の記録・GA4 のすべてで使う。
 */
export const STAFF_COOKIE = 'evenow_staff';
const BOT_RE = /bot|crawler|spider|slurp|preview|facebookexternalhit|headless|lighthouse|evenowcheck/i;

export async function isStaffOrBot(): Promise<boolean> {
  const ua = (await headers()).get('user-agent') ?? '';
  if (!ua || BOT_RE.test(ua)) return true;
  if ((await cookies()).get(STAFF_COOKIE)?.value === '1') return true;
  return isAdmin();
}

export async function markStaffDevice(on = true) {
  const jar = await cookies();
  if (on) jar.set(STAFF_COOKIE, '1', { sameSite: 'lax', path: '/', maxAge: 365 * 86400, secure: process.env.NODE_ENV === 'production' });
  else jar.delete(STAFF_COOKIE);
}
