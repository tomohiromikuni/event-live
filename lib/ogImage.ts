import 'server-only';
import { unstable_cache } from 'next/cache';
import { createHash } from 'node:crypto';
import { q } from './db';
import { getSetting, setSetting } from './collect/run';
import { siteUrl } from './site';

/**
 * 共有画像（サムネ）を、X などがすぐ受け取れるようにする（運営者の報告 2027-01-02・v34.0）。
 * 前は開かれるたびに作っていて、最初の1回は2〜3秒・約500KB。X は長く待たず「画像なし」と覚え、しばらく出ないことがあった。
 * ①できた絵を覚えておく（同じ中身なら作り直さない） ②JPEG にして軽くする ③X の下書きができたら先に作っておく（warmDrafts）
 */
const VER = '1'; // 絵の描き方を変えたら上げる（覚えた絵を使わないように）

/** key＝絵に書くものの全部。中身が変わればちがう絵になる。make が失敗したときは覚えない */
export async function ogJpeg(key: unknown, make: () => Promise<Buffer>): Promise<Buffer> {
  const id = createHash('sha1').update(VER + JSON.stringify(key)).digest('hex');
  return Buffer.from(await unstable_cache(async () => (await make()).toString('base64'), ['og-jpeg', id], { revalidate: 30 * 86400 })(), 'base64');
}

/** 描いた絵（PNG）を、背景の写真に重ねて JPEG に */
export async function toJpeg(png: ArrayBuffer, bg?: Buffer | null): Promise<Buffer> {
  const sharp = (await import('sharp')).default;
  const img = bg ? sharp(bg).resize(1200, 630).composite([{ input: Buffer.from(png) }]) : sharp(Buffer.from(png)).flatten({ background: '#21134a' });
  return img.jpeg({ quality: 84, chromaSubsampling: '4:4:4' }).toBuffer();
}

/** X の文の中のリンクを、X と同じように1回開いておく（ページ → サムネ）。これで X が来たときは覚えた絵がすぐ返る */
export async function warmLinks(texts: string[], ms = 12_000): Promise<number> {
  const urls = [...new Set(texts.flatMap((t) => t.match(/https?:\/\/[^\s]+\/events\/[^\s]+/g) ?? []))].filter((u) => u.startsWith(`${siteUrl()}/`));
  const end = Date.now() + ms, headers = { 'User-Agent': 'Twitterbot/1.0 EvenowCheck' };
  let n = 0;
  const one = async () => {
    for (let u = urls.shift(); u && Date.now() < end; u = urls.shift()) {
      try {
        const html = await (await fetch(u, { headers, cache: 'no-store', signal: AbortSignal.timeout(8000) })).text();
        const img = html.match(/<meta name="twitter:image" content="([^"]+)"/)?.[1]?.replace(/&amp;/g, '&');
        if (!img?.startsWith(`${siteUrl()}/og/`)) continue;
        const r = await fetch(img, { headers, cache: 'no-store', signal: AbortSignal.timeout(8000) });
        await r.arrayBuffer();
        if (r.ok) n++;
      } catch { /* 先に作れなくても、開かれたときに作る */ }
    }
  };
  await Promise.all([one(), one(), one(), one()]);
  return n;
}

/** まだ出していない X の下書きのうち、前に見たあとに作った・書きかえたもののサムネを先に作る（tick の毎回・0円） */
export async function warmDrafts(): Promise<number> {
  const since = Number(await getSetting('og_warm_at', '0')) || 0;
  const rows = await q<{ text: string; updated_at: number }>("SELECT text, updated_at FROM sns_posts WHERE status = 'draft' AND updated_at > $1 ORDER BY updated_at LIMIT 24", [since]);
  if (!rows.length) return 0;
  await setSetting('og_warm_at', String(rows[rows.length - 1].updated_at));
  return warmLinks(rows.map((r) => r.text));
}
