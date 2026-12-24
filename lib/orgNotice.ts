import 'server-only';
import { one, q } from './db';
import { addDays, todayJST } from './dates';
import { checkNote, NOTICE_DELAY, NOTICE_EXTRA, NOTICE_REASON, NOTICE_STATES, noticeTitle, type NoticeState, type OrgNotice } from './noticeOptions';
import { siteUrl } from './site';

/** いま出すお知らせ（今日の分・明日の分の、それぞれいちばん新しいもの）。公認ページだけ。その日が終わると自動で出なくなる */
export async function currentNotices(eventId: number): Promise<OrgNotice[]> {
  const today = todayJST();
  const rows = await q<OrgNotice>(`SELECT DISTINCT ON (n.day) n.id, n.state, n.delay, n.reason, n.extras, n.note, n.day, n.created_at::float8 AS created_at
    FROM org_notices n JOIN events e ON e.id = n.event_id
    WHERE n.event_id = $1 AND n.canceled = 0 AND n.day IN ($2, $3) AND e.official = 1 AND e.lead_ver <> 0 AND e.status = 'scheduled'
    ORDER BY n.day, n.id DESC`, [eventId, today, addDays(today, 1)]);
  return rows.map((r) => ({ ...r, created_at: Number(r.created_at) }));
}

/** 今日が中止・終了なら、来場者の投稿を止める */
export const stopsToday = (list: OrgNotice[]) => list.find((n) => n.day === todayJST() && (n.state === 'cancel' || n.state === 'end'));

type Ev = { id: number; slug: string; name: string; start_date: string; end_date: string };
export type NoticeInput = { state?: unknown; delay?: unknown; reason?: unknown; extras?: unknown; note?: unknown; day?: unknown };

/** お知らせを出せる日（今日・明日のうち、開催期間に入る日） */
export function noticeDays(e: { start_date: string; end_date: string }): string[] {
  const t = todayJST();
  return [t, addDays(t, 1)].filter((d) => d >= e.start_date && d <= e.end_date);
}

export async function saveNotice(e: Ev, b: NoticeInput): Promise<{ ok: true } | { ok: false; error: string }> {
  const day = String(b.day ?? '');
  if (!noticeDays(e).includes(day)) return { ok: false, error: 'お知らせは、開催の前日から出せます' };
  const st = NOTICE_STATES.find((s) => s.value === b.state);
  if (!st || (day !== todayJST() && !st.tomorrow)) return { ok: false, error: '選択肢を選んでください' };
  const state: NoticeState = st.value;
  const delay = state === 'delay' ? NOTICE_DELAY.find((x) => x.value === b.delay)?.value ?? 'tbd' : '';
  const reason = ['delay', 'pause', 'cancel', 'end'].includes(state) ? NOTICE_REASON.find((x) => x.value === b.reason)?.value ?? '' : '';
  const picked = Array.isArray(b.extras) ? b.extras : [];
  const extras = day === todayJST() && state !== 'cancel' && state !== 'end' ? NOTICE_EXTRA.filter((x) => picked.includes(x.value)).map((x) => x.value).join(',') : '';
  const { note, error } = checkNote(typeof b.note === 'string' ? b.note.slice(0, 500) : '');
  if (error) return { ok: false, error };
  const now = Date.now();
  const lim = await one<{ n: number; at: number | null }>('SELECT COUNT(*)::int AS n, MAX(created_at)::float8 AS at FROM org_notices WHERE event_id = $1 AND created_at >= $2', [e.id, now - 86400_000]);
  if (lim?.at && now - Number(lim.at) < 3000) return { ok: false, error: '少し待ってからもう一度押してください' };
  if ((lim?.n ?? 0) >= 60) return { ok: false, error: '1日に出せる回数を超えました。運営にご連絡ください' };
  await q('INSERT INTO org_notices (event_id, state, delay, reason, extras, note, day, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)',
    [e.id, state, delay, reason, extras, note, day, now]);
  // 中止・終了なら、まだ出していない X の下書き（「本日開催」「明日開催」「現地の投稿」）を取り消す
  if (state === 'cancel' || state === 'end') await q("UPDATE sns_posts SET status = 'canceled', updated_at = $2 WHERE event_id = $1 AND status = 'draft' AND kind IN ('pre', 'today', 'live')", [e.id, now]);
  return { ok: true };
}

/** 直前のお知らせを取り消す（前のお知らせがあれば、そちらに戻る） */
export async function undoNotice(eventId: number, noticeId: number) {
  await q('UPDATE org_notices SET canceled = 1 WHERE id = $1 AND event_id = $2', [noticeId, eventId]);
}

/** 中止・ひとこと入りのお知らせが出たら、運営にメールで知らせる（設定があるときだけ・失敗しても投稿は通す） */
export async function mailNotice(e: Ev, b: NoticeInput) {
  const to = process.env.CONTACT_EMAIL, key = process.env.RESEND_API_KEY;
  const { note } = checkNote(typeof b.note === 'string' ? b.note : '');
  if (!to || !key || (b.state !== 'cancel' && !note)) return;
  const title = noticeTitle({ state: b.state as NoticeState, delay: String(b.delay ?? ''), day: String(b.day) }, todayJST());
  await fetch('https://api.resend.com/emails', {
    method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(8000),
    body: JSON.stringify({ from: process.env.CONTACT_FROM || 'イベナウ！ <onboarding@resend.dev>', to: [to], subject: `【イベナウ！】主催者のお知らせ：${title}（${e.name}）`,
      text: `${e.name}\n${title}\n${note ? `ひとこと：${note}\n` : ''}\nページ：${siteUrl()}/events/${e.slug}\nおかしいときは、管理画面のイベント編集「公認ページ・現地スタッフ」から消せます。` }),
  });
}
