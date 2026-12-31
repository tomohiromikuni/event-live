'use client';
import { useEffect } from 'react';

/**
 * どこから来たか（件数だけ数える・URL や個人の情報は送らない）。
 * 共有リンク（?ref=x など）→ 検索エンジン → X → LINE → ほかのサイト → 直接（ブックマーク・アプリ内など）
 */
function sourceOf(): string {
  try {
    const ref = new URLSearchParams(location.search).get('ref') ?? '';
    if (ref === 'poster') return 'qr'; // 会場に貼ったポスターのQRコード
    if (ref === 'insta') return 'insta'; // インスタのストーリーズのリンク
    if (ref) return ref.startsWith('x') ? 'x' : ref.startsWith('line') ? 'line' : 'share';
    const h = document.referrer ? new URL(document.referrer).hostname : '';
    if (!h) return 'direct';
    if (h === location.hostname || /(^|\.)evenow\.jp$/.test(h)) return 'internal';
    if (/(^|\.)google\.|(^|\.)bing\.com$|(^|\.)yahoo\.co|(^|\.)duckduckgo\.com$|(^|\.)ecosia\.org$|(^|\.)naver\.com$|(^|\.)baidu\.com$/.test(h)) return 'search';
    if (/(^|\.)(t\.co|x\.com|twitter\.com)$/.test(h)) return 'x';
    if (/(^|\.)line\.(me|naver\.jp)$/.test(h)) return 'line';
    if (/(^|\.)instagram\.com$/.test(h)) return 'insta';
    if (/(^|\.)(facebook\.com|threads\.net)$/.test(h)) return 'sns';
    return 'other';
  } catch { return 'direct'; }
}

/** イベントページが表示されたら閲覧を1回記録する（管理画面のアナリティクス用） */
export default function ViewBeacon({ eventId }: { eventId: number }) {
  useEffect(() => {
    fetch('/api/views', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ eventId, src: sourceOf() }), keepalive: true }).catch(() => {});
  }, [eventId]);
  return null;
}
