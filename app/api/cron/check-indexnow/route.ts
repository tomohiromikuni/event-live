import { NextResponse } from 'next/server';
import { cronAuthorized } from '@/lib/cron';
import { indexNowKey, pingIndexNow, submitIndexNow } from '@/lib/indexnow';
import { siteUrl } from '@/lib/site';

export const dynamic = 'force-dynamic';

/** 確認用（手動）：鍵のファイル（/<鍵>.txt）が鍵と同じ内容で公開されているか・IndexNow に送れるか。鍵の値そのものは返さない */
export async function POST(req: Request) {
  if (!cronAuthorized(req)) return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });
  const key = indexNowKey();
  if (!key) return NextResponse.json({ ok: false, error: 'INDEXNOW_KEY が未設定か、形式が違います（英数字とハイフン 8〜128文字）' });
  const r = await fetch(`${siteUrl()}/${key}.txt`, { cache: 'no-store' }).catch(() => null);
  const body = r ? await r.text() : '';
  const keyFile = { status: r?.status ?? 0, matches: body === key, contentType: r?.headers.get('content-type') ?? '' };
  const ping = await pingIndexNow().then((x) => ({ ok: true, ...x })).catch((e) => ({ ok: false, error: e instanceof Error ? e.message : String(e) }));
  // 前回から変わったイベントが無くて何も送らなかったときは、トップページを1件送って受け付けられるかを確かめる
  const test = 'sent' in ping && ping.sent === 0 && keyFile.matches
    ? await submitIndexNow([`${siteUrl()}/`]).then((status) => ({ status })).catch((e) => ({ error: e instanceof Error ? e.message : String(e) }))
    : undefined;
  return NextResponse.json({ ok: keyFile.matches && ping.ok, keyLength: key.length, keyFile, ping, test });
}
