import type { MetadataRoute } from 'next';
import { siteUrl } from '@/lib/site';

export default function robots(): MetadataRoute.Robots {
  return {
    // AI検索（ChatGPT・Claude・Perplexity・Gemini など）のクローラーにも、はっきり許可を書く（2026-12）
    rules: [
      { userAgent: '*', allow: '/', disallow: ['/admin', '/admin-login', '/api/', '/staff/', '/poster/'] },
      { userAgent: ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Applebot-Extended', 'Bingbot'], allow: ['/', '/llms.txt'], disallow: ['/admin', '/admin-login', '/api/', '/staff/', '/poster/'] },
    ],
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
