import { todayJST } from './dates';
/**
 * SNS共有用の文章とリンク。X の文字数（日本語は1文字=2、URLは23として数える・上限280）に収める。
 */
export const X_LIMIT = 280;
const URL_WEIGHT = 23;

/** X の数え方での文字数（全角=2、半角=1、URL=23） */
export function xLength(text: string): number {
  let n = 0;
  for (const part of text.split(/(https?:\/\/\S+)/)) {
    if (/^https?:\/\//.test(part)) { n += URL_WEIGHT; continue; }
    for (const ch of part) n += /[\u0000-ჿ -‍‐-‟′-‷]/.test(ch) ? 1 : 2;
  }
  return n;
}

/**
 * 本文行・URL・タグから投稿文を組み立てる。長すぎるときは本文の後ろの行から削り、最後は本文を切り詰める。
 * URL とタグ（先頭の3つ）は必ず残す。
 */
export function composePost(lines: string[], url: string, tags: string[], limit = X_LIMIT): string {
  const body = lines.filter(Boolean);
  let n = tags.length;
  const tailOf = () => `\n${url}\n${tags.slice(0, n).join(' ')}`;
  while (n > 3 && xLength(body.join('\n') + tailOf()) > limit) n--; // 入りきらないときは、4つ目からのタグを先に外す（本文を優先）
  const tail = tailOf();
  while (body.length > 1 && xLength(body.join('\n') + tail) > limit) body.pop();
  let text = body.join('\n');
  while (text.length > 0 && xLength(text + tail) > limit) text = text.slice(0, -2) + '…';
  return text + tail;
}

/** リンクに付ける時刻（分・36進）：X は URL ごとに画像を覚えるので、状況が変わるたびに別のURLにし、サムネにその時刻の状況を出す（lib/sns/now.ts） */
export const nowTok = (ms: number) => Math.ceil(ms / 60_000).toString(36);

/** 「Tシャツ・タオルの売り切れ情報あり！」（運営者の依頼 2027-01-02）。長い・多いときは「Tシャツ ほか2点の〜」。商品名が分からなければ「グッズの〜」 */
export function soldText(names: string[], max = 24): string {
  const cut = (n: string) => ([...n].length > max - 6 ? `${[...n].slice(0, max - 7).join('')}…` : n), l = names.map(cut);
  let k = Math.min(3, l.length);
  while (k > 1 && [...l.slice(0, k).join('・')].length > max) k--;
  return `${l.length ? `${l.slice(0, k).join('・')}${l.length > k ? ` ほか${l.length - k}点` : ''}` : 'グッズ'}の売り切れ情報あり！`;
}

/** 共有リンク（どこから来たか分かるように ref を付ける） */
export function shareUrl(base: string, path: string, ref: string) {
  return `${base}${path}${path.includes('?') ? '&' : '?'}ref=${encodeURIComponent(ref)}${ref === 'x' || ref === 'line' ? `&d=${todayJST().slice(5).replace('-', '')}&c=2` : ''}`; // d＝共有した日。X・LINE が覚えている前の日の画像を使わせない・画像に「明日開催！」「本日開催！」を出す（lib/ogLive.tsx）
}

/** X の投稿画面（本文にURLも含めて渡す） */
export const xIntent = (text: string) => `https://x.com/intent/post?text=${encodeURIComponent(text)}`;
/** LINE の共有画面（本文にURLも含めて渡す） */
export const lineShare = (text: string) => `https://line.me/R/share?text=${encodeURIComponent(text)}`;
