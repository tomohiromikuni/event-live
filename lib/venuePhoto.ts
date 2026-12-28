import 'server-only';
import { one, q } from './db';
import { todayJST } from './dates';
import { photoFitsSeason, type PhotoMeta } from './photoSeason';

/**
 * 会場の写真（運営者の判断・2026-11：テーマ写真より、その場所の写真を使えるところは使う）。
 * Wikimedia Commons から、会場の近く（位置）や会場名で写真を探し、商用利用できるライセンス（CC0・パブリックドメイン・CC BY・CC BY-SA）
 * のものだけを使う。作者・ライセンス・元のページを表示する（クレジット）。NC（非営利）・ND（改変禁止）・不明のものは使わない。
 * 地図・看板・ロゴ・案内図などの写真や、縦長・小さい写真は使わない。見つからなければテーマ写真のまま。
 * 写真は Commons のサーバーから直接表示する（保存しない）。公式サイトの画像は使わない（方針どおり）。
 */
const API = 'https://commons.wikimedia.org/w/api.php';
const UA = `EVENOW-bot/1.0 (+${process.env.NEXT_PUBLIC_SITE_URL || 'https://www.evenow.jp'}/about)`;
const OK_LICENSE = /^(cc0|public domain|pd|cc by(-sa)? ?\d(\.\d)?|cc-by(-sa)?-\d(\.\d)?)/i;
const BAD_LICENSE = /(nc|nd|non-?commercial|no ?deriv|fair use)/i;
const BAD_TITLE = /(map|plan|diagram|logo|sign(board)?|manhole|ticket|poster|flyer|leaflet|地図|案内図|看板|標識|マンホール|ロゴ|ポスター|チラシ|パンフ|時刻表|路線図|説明板|記念碑の碑文)/i;
const RECHECK_DAYS = 60;

type Page = {
  title: string; index?: number;
  imageinfo?: { thumburl?: string; thumbwidth?: number; thumbheight?: number; width: number; height: number; mime: string; descriptionurl: string;
    extmetadata?: Record<string, { value: string } | undefined> }[];
};
const norm = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[\s_・()（）「」\-.,]/g, '');
const strip = (h: string) => h.replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/\s+/g, ' ').trim();

/** 季節の手がかり（題名・説明・カテゴリ・撮影日） */
const metaOf = (p: Page): PhotoMeta => {
  const x = p.imageinfo?.[0]?.extmetadata;
  const v = (k: string) => strip(x?.[k]?.value ?? '');
  return { title: p.title, text: `${v('ObjectName')} ${v('ImageDescription').slice(0, 600)} ${v('Categories').replace(/\|/g, ' ')}`, date: v('DateTimeOriginal') };
};

async function query(params: Record<string, string>): Promise<Page[]> {
  const u = `${API}?${new URLSearchParams({
    action: 'query', format: 'json', formatversion: '2', prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiurlwidth: '1200',
    iiextmetadatafilter: 'LicenseShortName|Artist|Credit|ObjectName|ImageDescription|Categories|DateTimeOriginal', ...params,
  })}`;
  const res = await fetch(u, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(12000), cache: 'no-store' });
  if (!res.ok) throw new Error(`Commons ${res.status}`);
  const j = await res.json() as { query?: { pages?: Page[] } };
  return j.query?.pages ?? [];
}

/** 球場・ドームでのライブには会場の写真を使わない（野球の写真が出ていたため・運営者の依頼 2026-12-28）。写真の題名だけでは中身が分からないので、会場の種類で外す */
const BALLPARK_LIVE = `(venue_name ~ 'ドーム|スタジアム|球場|エスコンフィールド' AND genre_id IN (SELECT id FROM genres WHERE slug = 'music'))`;

export type VenuePhoto = { url: string; credit: string; page: string };

/** 会場の写真を探す（見つからなければ null） */
export async function findVenuePhoto(ev: { name: string; start_date: string; venue_name: string; city: string; lat: number; lng: number }): Promise<VenuePhoto | null> {
  const venue = (ev.venue_name || '').replace(/[（(].*?[）)]/g, '').trim();
  // 写真の題名に入っていてほしい言葉：会場名と、イベント名から「イルミネーション」などを外した場所の名前
  const place = ev.name.normalize('NFKC').replace(/[（(「『【].*?[）)」』】]/g, '').replace(/(19|20)\d{2}(\s*[-〜~–]\s*(19|20)?\d{2,4})?/g, '')
    .split(/[\s　]/)[0].replace(/(ウィンター|ウインター|スイート|クリスマス)?(イルミネーション|イルミ|ライトアップ|ナイト|フェスタ|フェスティバル|まつり|祭り?|花火大会|花火).*$/, '');
  const words = [venue, venue.replace(/(公園|広場|会場|特設会場)$/, ''), place].map(norm).filter((w) => w.length >= 3);
  const lists: { pages: Page[]; geo: boolean }[] = [];
  if (ev.lat || ev.lng) {
    lists.push({ geo: true, pages: await query({ generator: 'geosearch', ggscoord: `${ev.lat}|${ev.lng}`, ggsradius: '600', ggsnamespace: '6', ggslimit: '40' }).catch(() => []) });
  }
  if (venue.length >= 2) {
    lists.push({ geo: false, pages: await query({ generator: 'search', gsrsearch: `${venue} ${ev.city} filetype:bitmap`, gsrnamespace: '6', gsrlimit: '20' }).catch(() => []) });
  }
  let best: { p: Page; score: number } | null = null;
  for (const { pages, geo } of lists) {
    for (const p of pages) {
      const ii = p.imageinfo?.[0];
      if (!ii?.thumburl || !/image\/(jpeg|png|webp)/.test(ii.mime)) continue;
      if (ii.width < 1000 || ii.width < ii.height * 1.25) continue; // 小さい・縦長は使わない
      if (BAD_TITLE.test(p.title)) continue;
      const lic = strip(ii.extmetadata?.LicenseShortName?.value ?? '');
      if (!OK_LICENSE.test(lic) || BAD_LICENSE.test(lic)) continue;
      const t = norm(`${p.title} ${strip(ii.extmetadata?.ObjectName?.value ?? '')}`);
      const nameHit = words.some((w) => t.includes(w));
      // 写真の題名に会場（場所）の名前があるものだけ使う（近くのビルなど、関係のない写真を避ける）
      if (!nameHit) continue;
      if (!photoFitsSeason(ev, metaOf(p))) continue; // 季節に合わない写真（冬のイベントに桜など）は使わない（2026-12）
      const score = (geo ? 3 : 0) + Math.min(3, ii.width / 1500) - (p.index ?? 0) * 0.05;
      if (!best || score > best.score) best = { p, score };
    }
  }
  if (!best) return null;
  const ii = best.p.imageinfo![0];
  const artist = strip(ii.extmetadata?.Artist?.value ?? '').slice(0, 60) || '不明';
  const lic = strip(ii.extmetadata?.LicenseShortName?.value ?? '');
  return { url: ii.thumburl!, credit: `${artist}／${lic}`, page: ii.descriptionurl };
}

/** 写真のないイベントに、会場の写真を入れる（1回 limit 件。見つからなかったものは60日あけて探し直す） */
export async function fillVenuePhotos(limit = 3): Promise<{ id: number; name: string; found: boolean }[]> {
  const rows = await q<{ id: number; name: string; start_date: string; venue_name: string; city: string; lat: number; lng: number }>(
    `SELECT id, name, start_date, venue_name, city, lat, lng FROM events WHERE published = 1 AND image_url = '' AND end_date >= $1
       AND (lat <> 0 OR venue_name <> '') AND photo_checked_at < $2 AND NOT ${BALLPARK_LIVE} ORDER BY start_date LIMIT $3`,
    [todayJST(), Date.now() - RECHECK_DAYS * 86400_000, limit]);
  const out = [];
  for (const r of rows) {
    const ph = await findVenuePhoto(r).catch(() => null);
    if (ph) await q('UPDATE events SET image_url = $1, image_credit = $2, image_page = $3, photo_checked_at = $4, photo_season = 1 WHERE id = $5 AND image_url = \'\'', [ph.url, ph.credit, ph.page, Date.now(), r.id]);
    else await q('UPDATE events SET photo_checked_at = $1 WHERE id = $2', [Date.now(), r.id]);
    out.push({ id: r.id, name: r.name, found: !!ph });
  }
  return out;
}

/** 1件だけ（管理画面の「会場マップを自動作成」・地図の自動作成のあと） */
export async function fillVenuePhoto(eventId: number): Promise<string> {
  const r = await one<{ id: number; name: string; start_date: string; venue_name: string; city: string; lat: number; lng: number; image_url: string }>(
    `SELECT id, name, start_date, venue_name, city, lat, lng, image_url FROM events WHERE id = $1 AND NOT ${BALLPARK_LIVE}`, [eventId]);
  if (!r || r.image_url) return '';
  const ph = await findVenuePhoto(r).catch(() => null);
  if (!ph) { await q('UPDATE events SET photo_checked_at = $1 WHERE id = $2', [Date.now(), eventId]); return ''; }
  await q('UPDATE events SET image_url = $1, image_credit = $2, image_page = $3, photo_checked_at = $4, photo_season = 1 WHERE id = $5', [ph.url, ph.credit, ph.page, Date.now(), eventId]);
  return '会場の写真（Wikimedia Commons）を入れました';
}

/**
 * すでに入っている会場の写真が季節に合うかを確かめ、合わないものはテーマ写真にもどす（tick・0円・1回50枚まで・1枚につき1回・2026-12）。
 * 管理画面で手で入れた画像（元のページの記録が無いもの）には触らない。
 */
export async function photoSeasonStep(): Promise<string> {
  const rows = await q<{ id: number; name: string; start_date: string; image_page: string }>(
    `SELECT id, name, start_date, image_page FROM events WHERE image_url <> '' AND image_page LIKE '%/wiki/File:%' AND photo_season = 0 AND end_date >= $1
     ORDER BY published DESC, start_date LIMIT 50`, [todayJST()]);
  if (!rows.length) return '確かめる写真なし';
  const key = (t: string) => t.replace(/_/g, ' ').normalize('NFC').trim();
  const title = (page: string) => { const t = page.split('/wiki/')[1] ?? ''; try { return key(decodeURIComponent(t)); } catch { return key(t); } };
  const pages = await query({ titles: [...new Set(rows.map((r) => title(r.image_page)))].join('|') });
  const by = new Map(pages.map((p) => [key(p.title), p]));
  const off: string[] = [];
  let ok = 0;
  for (const r of rows) {
    const p = by.get(title(r.image_page));
    if (photoFitsSeason(r, p ? metaOf(p) : { title: title(r.image_page) })) { await q('UPDATE events SET photo_season = 1 WHERE id = $1', [r.id]); ok++; continue; }
    await q("UPDATE events SET image_url = '', image_credit = '', image_page = '', photo_season = 1, photo_checked_at = $1 WHERE id = $2", [Date.now(), r.id]);
    off.push(r.name);
  }
  return `会場の写真 ${rows.length}枚：季節に合う ${ok}・テーマ写真にもどした ${off.length}${off.length ? `（${off.slice(0, 5).join('、')}${off.length > 5 ? 'ほか' : ''}）` : ''}`;
}
