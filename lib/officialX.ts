import 'server-only';
import { q } from './db';
import { fetchHtml } from './collect/web';
import { todayJST } from './dates';
import { BIG_EVENT_SQL } from './tempFacilities';
import { yearEndSql, yearEndWindow } from './priority';

/**
 * 公式 X（運営者の判断 2026-12・案A）：イベントの公式サイトのトップに貼ってある X（Twitter）のアカウントへのリンクだけを使う。
 * AI で探さない（なりすまし・別のアカウントを拾わないため）・埋め込みはしない（重い・見た人の情報が X に送られる）・0円。
 * アカウントが2つ以上あるページ（会場の会社・自治体のアカウントが混ざる）や、自治体のサイト（市の X になる）は使わない。
 */
const RESERVED = new Set(['share', 'intent', 'home', 'search', 'hashtag', 'i', 'widgets', 'login', 'signup', 'explore', 'settings', 'tos', 'privacy', 'about', 'messages', 'notifications', 'compose', 'x', 'twitter', 'jack']);
const MUNICIPAL_RE = /(\.lg\.jp$|^(www\.)?(city|town|vill|pref)\.)/;

/** ページの HTML から X のアカウント名を1つだけ取り出す（無い・2つ以上なら ''） */
export function xHandleFrom(html: string): string {
  const handles = new Set<string>();
  const re = /href\s*=\s*["']https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\/(?:#!\/)?@?([A-Za-z0-9_]{1,15})\/?(?:[?#][^"']*)?["']/gi;
  for (const m of html.matchAll(re)) {
    const h = m[1];
    if (!RESERVED.has(h.toLowerCase())) handles.add(h);
  }
  const uniq = [...new Set([...handles].map((h) => h.toLowerCase()))];
  return uniq.length === 1 ? [...handles][0] : '';
}

/** 定期実行：公開中のイベントの公式サイトを見て、公式 X のリンクを入れる（14日に1回・年末年始→大型→開催が近い順・時間で区切る） */
export async function officialXStep(budgetMs = 8000): Promise<string> {
  const t0 = Date.now();
  const today = todayJST();
  const rows = await q<{ id: number; official_url: string }>(`SELECT e.id, e.official_url FROM events e
    WHERE e.published = 1 AND e.end_date >= $1 AND e.official_url LIKE 'http%' AND e.official_x_at < $2
    ORDER BY ${yearEndSql('$3', '$4')} DESC, ${BIG_EVENT_SQL} DESC, e.start_date LIMIT 12`, [today, Date.now() - 14 * 86400_000, ...yearEndWindow(today)]);
  let done = 0, found = 0;
  for (const r of rows) {
    if (Date.now() - t0 > budgetMs) break;
    let handle = '';
    try {
      if (!MUNICIPAL_RE.test(new URL(r.official_url).host)) {
        const html = await fetchHtml(r.official_url).catch(() => null);
        if (html) handle = xHandleFrom(html);
      }
    } catch { /* URL が読めないものは空のまま */ }
    await q('UPDATE events SET official_x = $1, official_x_at = $2 WHERE id = $3', [handle, Date.now(), r.id]);
    done++; if (handle) found++;
  }
  return rows.length ? `公式サイト ${done}件を見て、公式Xを ${found}件見つけました` : '';
}
