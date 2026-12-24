import 'server-only';
import { one, q } from '@/lib/db';
import { leadToken, staffToken } from '@/lib/fieldStaff';
import { siteUrl } from '@/lib/site';

/**
 * 公認のご相談の「依頼内容」（選択式・2026-12・運営者の依頼）。
 * 届いた依頼は管理画面の「問い合わせ」に下書き（いま → 切り替え後）として出し、運営が確認ボタンを押すとまとめて切り替わる。
 * なりすまし対策：依頼元のメールのドメインが公式サイトと同じかを自動で調べて見せる（自動では切り替えない）。
 */
export type OfficialRequest = { official: boolean; parkingOnly: boolean; staff: boolean };
export const REQUEST_LABELS: Record<keyof OfficialRequest, string> = {
  official: '公認ページにしたい',
  parkingOnly: '駐車場だけの表示にしたい（トイレ・シャトルバスを外す）',
  staff: '現地スタッフの入力を使いたい（スタッフ用のQRコードがほしい）',
};

export function parseRequest(v: string | null | undefined): OfficialRequest | null {
  if (!v) return null;
  try {
    const o = JSON.parse(v) as Partial<OfficialRequest>;
    const r = { official: !!o.official, parkingOnly: !!o.parkingOnly, staff: !!o.staff };
    return r.official || r.parkingOnly || r.staff ? r : null;
  } catch { return null; }
}

const FREE_MAIL = /(^|\.)(gmail\.com|googlemail\.com|yahoo\.co\.jp|yahoo\.com|ymail\.ne\.jp|icloud\.com|me\.com|mac\.com|outlook\.com|outlook\.jp|hotmail\.com|hotmail\.co\.jp|live\.jp|live\.com|msn\.com|docomo\.ne\.jp|ezweb\.ne\.jp|au\.com|softbank\.ne\.jp|i\.softbank\.jp|ybb\.ne\.jp|nifty\.com|biglobe\.ne\.jp|ocn\.ne\.jp|so-net\.ne\.jp|aol\.com|proton\.me|protonmail\.com)$/i;
/** 登録できる単位のドメイン（xxx.co.jp・city.xxx.lg.jp などは3つ、ほかは2つ） */
function baseDomain(host: string) {
  const p = host.toLowerCase().replace(/^www\./, '').split('.').filter(Boolean);
  const n = /\.(lg|go|co|or|ne|ac|ed|gr|ad)\.jp$/.test(`.${p.slice(-2).join('.')}`) ? (p.slice(-2)[0] === 'lg' ? 4 : 3) : 2;
  return p.slice(-Math.min(n, p.length)).join('.');
}
export type DomainCheck = { level: 'match' | 'free' | 'mismatch' | 'unknown'; text: string };
/** 依頼元のメールのドメインと、イベントの公式サイトのドメインを比べる */
export function checkDomain(email: string, officialUrl: string | null | undefined): DomainCheck {
  const d = (email.split('@')[1] ?? '').toLowerCase();
  if (!d) return { level: 'unknown', text: 'メールアドレスが読めません' };
  if (FREE_MAIL.test(d)) return { level: 'free', text: `⚠️ フリーメール・携帯のメール（${d}）です。公式サイトに載っている連絡先で確認してから切り替えてください` };
  let host = '';
  try { host = officialUrl ? new URL(officialUrl).hostname : ''; } catch { host = ''; }
  if (!host) return { level: 'unknown', text: `公式サイトが登録されていないため比べられません（メール：${d}）。公式の連絡先で確認してください` };
  if (baseDomain(d) === baseDomain(host) || d === host.replace(/^www\./, '')) return { level: 'match', text: `✅ 公式サイトと同じドメインです（${d}）` };
  return { level: 'mismatch', text: `⚠️ 公式サイト（${host}）とメール（${d}）のドメインが違います。公式の連絡先で確認してから切り替えてください` };
}

type Ev = { id: number; slug: string; name: string; official: number; hide_cats: string; staff_ver: number; lead_ver: number; official_url: string };
const loadEv = (id: number) => one<Ev>('SELECT id, slug, name, official, hide_cats, staff_ver, lead_ver, official_url FROM events WHERE id = $1', [id]);

/** 切り替え後の状態（下書き） */
export function plan(ev: Ev, r: OfficialRequest) {
  return {
    official: r.official ? 1 : ev.official,
    hide_cats: r.parkingOnly ? 'toilet,shuttle' : ev.hide_cats,
    staff_ver: r.staff && !(ev.staff_ver > 0) ? Math.abs(ev.staff_ver) + 1 : ev.staff_ver,
    lead_ver: r.staff && (r.official || ev.official) && !(ev.lead_ver > 0) ? Math.abs(ev.lead_ver) + 1 : ev.lead_ver, // 責任者用（お知らせ）は公認ページだけ
  };
}

/** 依頼どおりに切り替える（前の状態は元に戻すために残す） */
export async function applyRequest(inquiryId: number): Promise<string | null> {
  const iq = await one<{ event_id: number | null; request: string; applied_at: number }>('SELECT event_id, request, applied_at::float8 AS applied_at FROM inquiries WHERE id = $1', [inquiryId]);
  const r = parseRequest(iq?.request);
  if (!iq || !iq.event_id || !r) return '切り替えられる依頼ではありません';
  if (Number(iq.applied_at) > 0) return 'すでに切り替えています';
  const ev = await loadEv(iq.event_id);
  if (!ev) return 'イベントが見つかりません';
  const next = plan(ev, r);
  await q('UPDATE events SET official = $2, hide_cats = $3, staff_ver = $4, updated_at = $5, lead_ver = $6 WHERE id = $1', [ev.id, next.official, next.hide_cats, next.staff_ver, Date.now(), next.lead_ver]);
  await q('UPDATE inquiries SET applied_at = $2, applied_prev = $3 WHERE id = $1',
    [inquiryId, Date.now(), JSON.stringify({ official: ev.official, hide_cats: ev.hide_cats, staff_ver: ev.staff_ver, lead_ver: ev.lead_ver })]);
  return null;
}

/** 切り替えを元に戻す（スタッフ用リンクを今回発行したときは止める＝前のリンクは戻らない） */
export async function undoRequest(inquiryId: number): Promise<string | null> {
  const iq = await one<{ event_id: number | null; applied_prev: string }>('SELECT event_id, applied_prev FROM inquiries WHERE id = $1', [inquiryId]);
  if (!iq?.event_id || !iq.applied_prev) return '元に戻せる記録がありません';
  const prev = JSON.parse(iq.applied_prev) as { official: number; hide_cats: string; staff_ver: number; lead_ver?: number };
  const ev = await loadEv(iq.event_id);
  if (!ev) return 'イベントが見つかりません';
  const staff = prev.staff_ver > 0 ? ev.staff_ver : -Math.abs(ev.staff_ver);
  const lead = prev.lead_ver === undefined || prev.lead_ver > 0 ? ev.lead_ver : -Math.abs(ev.lead_ver);
  await q('UPDATE events SET official = $2, hide_cats = $3, staff_ver = $4, updated_at = $5, lead_ver = $6 WHERE id = $1', [ev.id, prev.official, prev.hide_cats, staff, Date.now(), lead]);
  await q("UPDATE inquiries SET applied_at = 0, applied_prev = '' WHERE id = $1", [inquiryId]);
  return null;
}

/** 切り替えたあとに主催者へ送る返信の文面（運営がコピーして送る。自動では送らない） */
export async function replyText(inquiryId: number): Promise<string> {
  const iq = await one<{ event_id: number; request: string; name: string }>('SELECT event_id, request, name FROM inquiries WHERE id = $1', [inquiryId]);
  const r = parseRequest(iq?.request);
  const ev = iq ? await loadEv(iq.event_id) : undefined;
  if (!iq || !r || !ev) return '';
  const url = `${siteUrl()}/events/${ev.slug}`;
  const lines = [
    `${iq.name ? `${iq.name} 様` : 'ご担当者様'}`,
    '',
    'イベナウ！運営（Wide Link株式会社）です。ご相談ありがとうございます。',
    `「${ev.name}」のページを、ご依頼の内容で切り替えました。`,
    '',
    ...(ev.official ? ['・公認ページとして表示しています（写真の左上に「公認」の印）'] : []),
    ...(ev.hide_cats.includes('toilet') ? ['・駐車場だけの表示にしました（トイレ・シャトルバスの表示を外しています）'] : []),
    `ページ：${url}`,
    ...(ev.staff_ver > 0 ? [
      '',
      '■ 現地スタッフ用のリンク（このリンクを開いた携帯から、駐車場などのいまの状況を入力できます）',
      `${siteUrl()}/staff/${staffToken(ev.id, ev.staff_ver)}`,
      '・アプリ・ログインは不要です。QRコードにして、スタッフの方にお配りください',
      '・関係者の方だけにお配りください。漏れたときは、ご連絡いただければすぐに作り直します',
      '・開催が終わると自動で使えなくなります',
    ] : []),
    '',
    ...(ev.official && ev.lead_ver > 0 ? [
      '■ 責任者用のリンク（「予定どおり開催」「開始が遅れます」「中止」などのお知らせと、ひとことを出せます）',
      `${siteUrl()}/staff/${leadToken(ev.id, ev.lead_ver)}`,
      '・開催の前日から使えます。押すと、イベントのページの写真のすぐ下に「主催者からのお知らせ」としてすぐに出ます',
      '・中止も出せるため、責任者の方だけがお使いください（スタッフの方には上のリンクをお配りください）',
      '',
    ] : []),
    '表示の変更や停止のご希望があれば、このメールにご返信ください。',
    '',
    'イベナウ！運営（Wide Link株式会社）',
  ];
  return lines.join('\n');
}
