import { M_PLUS_Rounded_1c } from 'next/font/google';
import type { Metadata, Viewport } from 'next';
import 'leaflet/dist/leaflet.css';
import './globals.css';
import { getLang } from '@/lib/lang';
import { LANG_META } from '@/lib/i18n';
import { SITE_DESCRIPTION, SITE_NAME, SITE_NAME_KANA, UNOFFICIAL, siteUrl } from '@/lib/site';

const OG_IMAGE = { url: '/og.png', width: 1200, height: 630, alt: `${SITE_NAME}（${SITE_NAME_KANA}）イベントの「今」がわかる。` };
const TAG = UNOFFICIAL ? '【非公式】' : '';
export const metadata: Metadata = {
  // サービス名のカナ「イベナウ！」にそろえる（CLAUDE.md の表記の決まり・2026-12）。外国語版は各ページで英字の EVENOW を使う
  title: { default: `${SITE_NAME_KANA}（${SITE_NAME}）｜イベント会場の駐車場・トイレの混雑が「今」わかる${TAG}`, template: `%s｜${SITE_NAME_KANA}${TAG}` },
  description: `${UNOFFICIAL ? '非公式・' : ''}${SITE_DESCRIPTION}`,
  metadataBase: new URL(siteUrl()),
  // SNS 共有用の画像（1200×630）。元データは docs/og-image.html
  openGraph: { siteName: `${SITE_NAME}（${SITE_NAME_KANA}）`, type: 'website', locale: 'ja_JP', images: [OG_IMAGE] },
  twitter: { card: 'summary_large_image', images: [OG_IMAGE.url] },
  // Google Search Console の所有権確認（HTMLタグ方式）。content の値を環境変数に入れる
  ...(process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION ? { verification: { google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION } } : {}),
};
// フォントは自分のサイトから配る（Google Fonts へ別に取りに行かない＝表示を止める読み込みを1つ減らす・2026-12）
// 太さは 500・700・900 の3種類（800 は見た目の差がほとんど無いので外した＝表示の前に読む指定を約4分の3に・2026-12。CSS の 800 はブラウザが 900 で表示する）
const rounded = M_PLUS_Rounded_1c({ weight: ['500', '700', '900'], subsets: ['latin'], display: 'swap', preload: false, variable: '--font-rounded' });

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#fff6e6' };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  return (
    <html lang={LANG_META[lang].html} className={rounded.variable}>
      <head>
        {/* 地図の背景（国土地理院）へ先につないでおく（地図の表示を速く） */}
        <link rel="preconnect" href="https://cyberjapandata.gsi.go.jp" />
      </head>
      <body>
        {children}
      </body>
    </html>
  );
}
