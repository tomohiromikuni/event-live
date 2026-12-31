/** どこから来たか（ブラウザで判定した種類・components/ViewBeacon.tsx）。運営者の依頼 2026-12：分かりやすい言葉で */
export const SRC: Record<string, [string, string]> = {
  search: ['🔍', 'Google などの検索'], x: ['', 'X（旧Twitter）'], line: ['💬', 'LINE'], share: ['🔗', '共有されたリンク'],
  qr: ['🖨️', 'ポスターのQRから'], insta: ['📷', 'インスタから'], sns: ['📱', 'ほかのSNS'], internal: ['🏠', 'イベナウの中（トップ・検索）'], direct: ['⌨️', '直接（ブックマークなど）'], other: ['🌐', 'ほかのサイト'],
};
