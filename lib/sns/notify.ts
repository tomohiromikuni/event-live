import 'server-only';
import { q } from '../db';
import { getSetting, setSetting } from '../collect/run';
import { SITE_NAME, siteUrl } from '../site';
import { todayJST } from '../dates';
import { warmDrafts } from '../ogImage';
import { isPushDay, liveDraftNow, liveDraftUndo } from './compose';

/**
 * X の投稿待ちの下書きを、1日2回メールで知らせる（0円のまま手間を減らす：X API の自動投稿は有料のため）。
 * 朝（7〜10時）は当日案内、夕方（17〜20時）は前日案内。メールのリンクを押すと、文面入りの X の投稿画面が開く。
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
  const push = isPushDay(todayJST()); // 大晦日・元日は朝から前日案内もある
  const kinds = push ? ['today', 'pre'] : slot === 'am' ? ['today'] : ['pre']; // 現地の投稿は notifyLiveDrafts がすぐ知らせる
  const drafts = await q<{ id: number; kind: string; text: string; name: string }>(`SELECT p.id, p.kind, p.text, e.name FROM sns_posts p JOIN events e ON e.id = p.event_id
    WHERE p.status = 'draft' AND p.kind IN ($1, $2) ORDER BY p.created_at LIMIT 10`, [kinds[0], kinds[1] ?? kinds[0]]);
  await setSetting('sns_notify_slot', mark); // 下書きが無くても、この時間帯はもう見ない
  if (!drafts.length) return '';
  const admin = `${siteUrl()}/admin/sns/x`;
  const body = drafts.map((d, i) => `■${i + 1}. ${d.name}\n${d.text}\n▶ X で投稿する（押すと文面入りで開き、投稿済みになります）：\n${siteUrl()}/admin/x-go?id=${d.id}`).join('\n\n');
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: process.env.CONTACT_FROM || `${SITE_NAME} <onboarding@resend.dev>`, to: [to],
      subject: `【${SITE_NAME}】X の投稿待ち ${drafts.length}件${push ? '（年末年始・残りはスマホの管理ページに）' : slot === 'am' ? '（本日の案内）' : '（明日の案内）'}`,
      text: `X の投稿待ちの下書きがあります。リンクを押して「ポスト」を押すだけで投稿できます（料金はかかりません）。\n\n${body}\n\n管理画面（投稿済みにする・文面を直す）：${admin}`,
    }),
    signal: AbortSignal.timeout(15000),
  }).catch(() => null);
  return res?.ok ? `メールで${drafts.length}件を知らせました` : 'メールの送信に失敗';
}

/**
 * 「現地の投稿」の下書きができたら、すぐメールで知らせる（運営者の判断 2026-12・案B：1時間で消えるため、朝夕のまとめでは間に合わない）。
 * まだ知らせていない下書きだけ（`sns_live_notified`＝知らせた最後の作成時刻）。0円。
 */
export async function notifyLiveDrafts(): Promise<string> {
  const to = process.env.CONTACT_EMAIL, key = process.env.RESEND_API_KEY;
  if (!to || !key) return '';
  const since = Number(await getSetting('sns_live_notified', '0')) || 0;
  const drafts = await q<{ id: number; text: string; name: string; created_at: number }>(`SELECT p.id, p.text, e.name, p.created_at FROM sns_posts p JOIN events e ON e.id = p.event_id
    WHERE p.status = 'draft' AND p.kind = 'live' AND p.created_at > $1 ORDER BY p.created_at LIMIT 5`, [since]);
  if (!drafts.length) return '';
  await setSetting('sns_live_notified', String(Math.max(...drafts.map((d) => Number(d.created_at)))));
  const body = drafts.map((d, i) => `■${i + 1}. ${d.name}\n${d.text}\n▶ X で投稿する（押すと文面入りで開き、投稿済みになります）：\n${siteUrl()}/admin/x-go?id=${d.id}`).join('\n\n');
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: process.env.CONTACT_FROM || `${SITE_NAME} <onboarding@resend.dev>`, to: [to],
      subject: `【${SITE_NAME}】🔥 現地の投稿あり：${drafts[0].name}${drafts.length > 1 ? ` ほか${drafts.length - 1}件` : ''}（1時間以内に X へ）`,
      text: `来場者の投稿が届きました。1時間で下書きが消えるので、早めに X へどうぞ（料金はかかりません）。\n\n${body}\n\nスマホの管理ページ：${siteUrl()}/admin/m`,
    }),
    signal: AbortSignal.timeout(15000),
  }).catch(() => null);
  return res?.ok ? `現地の投稿を${drafts.length}件メールで知らせました` : '現地の投稿のメールに失敗';
}

/** 「長い列」・満車・売り切れの投稿が来た直後（運営者の依頼 2027-01-02・v33.8）：X の下書きをすぐ作り、できたらメールで知らせる。失敗しても来場者の投稿には影響しない */
export async function liveAlert(eventId: number, undo = false): Promise<void> {
  try { if (undo) await liveDraftUndo(eventId); else if (await liveDraftNow(eventId)) { await notifyLiveDrafts(); await warmDrafts(); } } catch (e) { console.error('liveAlert', e instanceof Error ? e.message : e); }
}
