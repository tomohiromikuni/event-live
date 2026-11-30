import 'server-only';
import { q } from '../db';
import { getSetting, setSetting } from '../collect/run';
import { SITE_NAME, siteUrl } from '../site';
import { xIntent } from '../share';
import { todayJST } from '../dates';

/**
 * X の投稿待ちの下書きを、1日2回メールで知らせる（0円のまま手間を減らす：X API の自動投稿は有料のため）。
 * 朝（7〜10時）は当日案内・現地の投稿、夕方（17〜20時）は前日案内。メールのリンクを押すと、文面入りの X の投稿画面が開く。
 * RESEND_API_KEY と CONTACT_EMAIL があるときだけ。同じ時間帯には1回だけ送る。
 */
export async function notifySnsDrafts(): Promise<string> {
  const to = process.env.CONTACT_EMAIL, key = process.env.RESEND_API_KEY;
  if (!to || !key) return 'メールの設定なし';
  const h = new Date(Date.now() + 9 * 3600_000).getUTCHours();
  const slot = h >= 7 && h < 10 ? 'am' : h >= 17 && h < 20 ? 'pm' : '';
  if (!slot) return '';
  const mark = `${todayJST()}:${slot}`;
  if ((await getSetting('sns_notify_slot', '')) === mark) return '';
  const kinds = slot === 'am' ? ['today', 'live'] : ['pre'];
  const drafts = await q<{ id: number; kind: string; text: string; name: string }>(`SELECT p.id, p.kind, p.text, e.name FROM sns_posts p JOIN events e ON e.id = p.event_id
    WHERE p.status = 'draft' AND p.kind IN ($1, $2) ORDER BY p.created_at LIMIT 10`, [kinds[0], kinds[1] ?? kinds[0]]);
  await setSetting('sns_notify_slot', mark); // 下書きが無くても、この時間帯はもう見ない
  if (!drafts.length) return '';
  const admin = `${siteUrl()}/admin/sns/x`;
  const body = drafts.map((d, i) => `■${i + 1}. ${d.name}\n${d.text}\n▶ X で投稿する（押すと文面入りで開きます）：\n${xIntent(d.text)}`).join('\n\n');
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: process.env.CONTACT_FROM || `${SITE_NAME} <onboarding@resend.dev>`, to: [to],
      subject: `【${SITE_NAME}】X の投稿待ち ${drafts.length}件（${slot === 'am' ? '本日の案内' : '明日の案内'}）`,
      text: `X の投稿待ちの下書きがあります。リンクを押して「ポスト」を押すだけで投稿できます（料金はかかりません）。\n\n${body}\n\n管理画面（投稿済みにする・文面を直す）：${admin}`,
    }),
    signal: AbortSignal.timeout(15000),
  }).catch(() => null);
  return res?.ok ? `メールで${drafts.length}件を知らせました` : 'メールの送信に失敗';
}
