/** @type {import('next').NextConfig} */
const nextConfig = {
  // DBドライバはバンドルせず node_modules から読み込む（PGlite は wasm ファイルを使うため）
  serverExternalPackages: ['@electric-sql/pglite', 'pg'],
  // 管理画面からガイドマップ（画像・PDF）をアップロードするため（Vercel の上限 4.5MB の内側）
  // 検索エンジンには、タイトル・正規URL（canonical）などを必ず <head> の中で返す（2026-12：Next.js 15 は Googlebot にも
  // メタ情報を後から流し込むことがあり、正規URLが <body> に入ると無視され、?ref=copy のURLが「重複・正規ページの指定なし」になったため）
  htmlLimitedBots: /Googlebot|Google-InspectionTool|[\w-]+-Google|Google-[\w-]+|Chrome-Lighthouse|bingbot|Bingbot|BingPreview|Slurp|DuckDuckBot|baiduspider|yandex|sogou|applebot|facebookexternalhit|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|Line|Yeti|ia_archiver|redditbot|GPTBot|OAI-SearchBot|ChatGPT-User|ClaudeBot|Claude-SearchBot|Claude-User|PerplexityBot|Perplexity-User|Amazonbot|CCBot/i,
  experimental: { serverActions: { bodySizeLimit: '4.5mb' } },
};
export default nextConfig;
