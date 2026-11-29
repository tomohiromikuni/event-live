import 'server-only';
import { one, q } from './db';
import { todayJST } from './dates';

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

async function query(params: Record<string, string>): Promise<Page[]> {
  const u = `${API}?${new URLSearchParams({
    action: 'query', format: 'json', formatversion: '2', prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiurlwidth: '1200',
    iiextmetadatafilter: 'LicenseShortName|Artist|Credit|ObjectName', ...params,
  })}`;
  const res = await fetch(u, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(12000), cache: 'no-store' });
  if (!res.ok) throw new Error(`Commons ${res.status}`);
  const j = await res.json() as { query?: { pages?: Page[] } };
  return j.query?.pages ?? [];
}

export type VenuePhoto = { url: string; credit: string; page: string };

/** 会場の写真を探す（見つからなければ null） */
export async function findVenuePhoto(ev: { name: string; venue_name: string; city: string; lat: number; lng: number }): Promise<VenuePhoto | null> {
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
  const rows = await q<{ id: number; name: string; venue_name: string; city: string; lat: number; lng: number }>(
    `SELECT id, name, venue_name, city, lat, lng FROM events WHERE published = 1 AND image_url = '' AND end_date >= $1
       AND (lat <> 0 OR venue_name <> '') AND photo_checked_at < $2 ORDER BY start_date LIMIT $3`,
    [todayJST(), Date.now() - RECHECK_DAYS * 86400_000, limit]);
  const out = [];
  for (const r of rows) {
    const ph = await findVenuePhoto(r).catch(() => null);
    if (ph) await q('UPDATE events SET image_url = $1, image_credit = $2, image_page = $3, photo_checked_at = $4 WHERE id = $5 AND image_url = \'\'', [ph.url, ph.credit, ph.page, Date.now(), r.id]);
    else await q('UPDATE events SET photo_checked_at = $1 WHERE id = $2', [Date.now(), r.id]);
    out.push({ id: r.id, name: r.name, found: !!ph });
  }
  return out;
}

/** 1件だけ（管理画面の「会場マップを自動作成」・地図の自動作成のあと） */
export async function fillVenuePhoto(eventId: number): Promise<string> {
  const r = await one<{ id: number; name: string; venue_name: string; city: string; lat: number; lng: number; image_url: string }>(
    'SELECT id, name, venue_name, city, lat, lng, image_url FROM events WHERE id = $1', [eventId]);
  if (!r || r.image_url) return '';
  const ph = await findVenuePhoto(r).catch(() => null);
  if (!ph) { await q('UPDATE events SET photo_checked_at = $1 WHERE id = $2', [Date.now(), eventId]); return ''; }
  await q('UPDATE events SET image_url = $1, image_credit = $2, image_page = $3, photo_checked_at = $4 WHERE id = $5', [ph.url, ph.credit, ph.page, Date.now(), eventId]);
  return '会場の写真（Wikimedia Commons）を入れました';
}
