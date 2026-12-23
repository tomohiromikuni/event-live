import 'server-only';
import { createSign } from 'crypto';
import { q } from './db';
import { siteUrl } from './site';
import { addDays, todayJST } from './dates';
import { getSetting, setSetting } from './collect/run';
import { newYearSeason, NEWYEAR_PATH } from './areas';

/**
 * Google に本当に登録されたかを自動で確かめる（運営者の依頼 2026-12・Search Console の URL検査 API・0円・読み取りだけ）。
 * 環境変数 GSC_SERVICE_ACCOUNT ＝ Google Cloud の「サービス アカウント」の鍵（JSON の中身をそのまま）。未設定なら何もしない。
 * この API は確かめるだけで、登録の申請はできない（申請は今までどおり Search Console で手作業）。
 * 1日2,000回までのため、未登録のものは1日1回、登録済みのものは7日に1回だけ見る。
 */
export const GSC_SITE = 'sc-domain:evenow.jp';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const INSPECT_URL = 'https://searchconsole.googleapis.com/v1/urlInspection/index:inspect';
const DAY = 86400_000;

function account(): { client_email: string; private_key: string } | null {
  const raw = (process.env.GSC_SERVICE_ACCOUNT || '').trim();
  if (!raw) return null;
  try {
    const j = JSON.parse(raw) as { client_email?: string; private_key?: string };
    if (!j.client_email || !j.private_key) return null;
    return { client_email: j.client_email, private_key: j.private_key.replace(/\\n/g, '\n') };
  } catch { return null; }
}
/** 設定の様子：none＝未設定 / bad＝値が読めない / ok */
export const gscState = (): 'none' | 'bad' | 'ok' => (!(process.env.GSC_SERVICE_ACCOUNT || '').trim() ? 'none' : account() ? 'ok' : 'bad');

async function token(scope = 'webmasters.readonly'): Promise<string> {
  const a = account()!;
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const head = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({ iss: a.client_email, scope: `https://www.googleapis.com/auth/${scope}`, aud: TOKEN_URL, iat: now, exp: now + 3600 })}`;
  let sig: string;
  try { sig = createSign('RSA-SHA256').update(head).sign(a.private_key).toString('base64url'); } catch { throw new Error('エラー：鍵が読めません。JSON の中身を全部貼り直してください'); }
  const res = await fetch(TOKEN_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: AbortSignal.timeout(10_000),
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${sig}` }) });
  const j = await res.json().catch(() => ({})) as { access_token?: string; error?: string };
  if (!j.access_token) throw new Error(`エラー：Google のログインに失敗しました（${j.error ?? res.status}）。鍵が消されていないか確認してください`);
  return j.access_token;
}

class Stop extends Error {}
async function inspect(tok: string, url: string): Promise<{ indexed: boolean; coverage: string; crawled: string }> {
  const res = await fetch(INSPECT_URL, { method: 'POST', headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(10_000),
    body: JSON.stringify({ inspectionUrl: url, siteUrl: GSC_SITE, languageCode: 'en-US' }) });
  const j = await res.json().catch(() => ({})) as { error?: { message?: string }; inspectionResult?: { indexStatusResult?: { verdict?: string; coverageState?: string; lastCrawlTime?: string } } };
  if (res.status === 403) throw new Stop(/has not been used|disabled/i.test(j.error?.message ?? '') ? 'エラー：Google Cloud で「Google Search Console API」がまだ有効になっていません' : 'エラー：Search Console の「ユーザーと権限」に、サービス アカウントのメールアドレスがまだ追加されていません');
  if (res.status === 429) throw new Stop('Google の1日の上限に達したため、続きは次の回に');
  const r = j.inspectionResult?.indexStatusResult;
  if (!res.ok || !r?.verdict) throw new Error(`エラー：Google の返事が読めません（${res.status}）`);
  return { indexed: r.verdict === 'PASS', coverage: (r.coverageState ?? '').slice(0, 120), crawled: r.lastCrawlTime ?? '' };
}

/** 新しいイベントを公開したら、サイトマップを Google に送り直して見に来てもらう（12時間に1回まで・0円・運営者の依頼 2026-12：もっと早く登録） */
async function resubmitSitemap(): Promise<string> {
  const last = Number(await getSetting('gsc_sitemap_at', '0')) || 0;
  if (Date.now() - last < 12 * 3600_000) return '';
  const [n] = await q<{ n: number }>('SELECT COUNT(*)::int AS n FROM events WHERE published = 1 AND is_sample = 0 AND created_at > $1', [last]);
  if (!n?.n) return '';
  await setSetting('gsc_sitemap_at', String(Date.now()));
  const res = await fetch(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(GSC_SITE)}/sitemaps/${encodeURIComponent(`${siteUrl()}/sitemap.xml`)}`,
    { method: 'PUT', headers: { Authorization: `Bearer ${await token('webmasters')}` }, signal: AbortSignal.timeout(8_000) });
  return res.ok ? 'サイトマップを Google に送り直しました' : `サイトマップの送り直しはできませんでした（${res.status}）`;
}

/** 定期実行：確かめる時期が来たページを、開催が近い順に見る（12秒まで） */
export async function gscCheckStep(ms = 12_000): Promise<{ message: string }> {
  const r = await checkIndexed(ms);
  if (gscState() !== 'ok' || /エラー/.test(r.message)) return r;
  const s = await resubmitSitemap().catch(() => '');
  return { message: [r.message, s].filter(Boolean).join('・') };
}
async function checkIndexed(ms: number): Promise<{ message: string }> {
  const st = gscState();
  if (st === 'none') return { message: '未設定（ホームの「Google に登録」に手順があります）' };
  if (st === 'bad') return { message: 'エラー：GSC_SERVICE_ACCOUNT の値が読めません。JSON の中身を全部貼り直してください' };
  const t = Date.now(), today = todayJST(), base = siteUrl();
  const due = `(g.slug IS NULL OR g.checked_at < CASE WHEN g.indexed = 1 THEN $1::bigint ELSE $2::bigint END)`;
  const evs = await q<{ slug: string }>(`SELECT e.slug FROM events e LEFT JOIN gsc_index g ON g.slug = e.slug
    WHERE e.published = 1 AND e.is_sample = 0 AND e.end_date >= $3 AND e.start_date <= $4 AND ${due}
    ORDER BY COALESCE(g.indexed, 0), (e.start_date < $3), e.start_date, e.id LIMIT 100`, [t - 7 * DAY, t - 20 * 3600_000, today, addDays(today, 90)]);
  const jobs = evs.map((e) => ({ slug: e.slug, url: `${base}/events/${e.slug}` }));
  if (newYearSeason(today)) {
    const hub = `page:${NEWYEAR_PATH}`;
    const [h] = await q<{ checked_at: number }>('SELECT checked_at FROM gsc_index WHERE slug = $1', [hub]);
    if (!h || Number(h.checked_at) < t - 20 * 3600_000) jobs.unshift({ slug: hub, url: `${base}${NEWYEAR_PATH}` });
  }
  if (!jobs.length) return { message: '今日の分は確かめました' };
  const tok = await token();
  let n = 0, ok = 0, bad = 0, stop = '';
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (jobs.length && !stop && Date.now() - t < ms) {
      const j = jobs.shift()!;
      try {
        const r = await inspect(tok, j.url);
        await q(`INSERT INTO gsc_index (slug, indexed, coverage, crawled, checked_at) VALUES ($1,$2,$3,$4,$5)
          ON CONFLICT (slug) DO UPDATE SET indexed = $2, coverage = $3, crawled = $4, checked_at = $5`, [j.slug, r.indexed ? 1 : 0, r.coverage, r.crawled, Date.now()]);
        n++; if (r.indexed) ok++;
      } catch (e) { if (e instanceof Stop) stop = e.message; else bad++; }
    }
  }));
  return { message: [n || !stop ? `${n}ページを確かめました（登録済み ${ok}・まだ ${n - ok}）` : '', bad ? `エラー ${bad}件` : '', stop].filter(Boolean).join('・') };
}

export type GscRow = { slug: string; indexed: number; coverage: string; checked_at: number };
export async function gscRows(): Promise<Map<string, GscRow>> {
  const rows = await q<GscRow>('SELECT slug, indexed, coverage, checked_at FROM gsc_index').catch(() => []);
  return new Map(rows.map((r) => [r.slug, { ...r, checked_at: Number(r.checked_at) }]));
}

/** Google の返事を短い日本語に */
export function coverageText(c: string): string {
  if (/unknown to Google/i.test(c)) return 'Google はまだこのページを知りません';
  if (/Discovered/i.test(c)) return 'Google は見つけたが、まだ読んでいません';
  if (/Crawled/i.test(c)) return 'Google は読んだが、まだ登録していません';
  if (/noindex/i.test(c)) return '⚠️ 登録しない設定になっています';
  if (/duplicate|alternate/i.test(c)) return '⚠️ ほかのページと同じと見なされています';
  return c ? `未登録（${c}）` : 'まだ登録されていません';
}
