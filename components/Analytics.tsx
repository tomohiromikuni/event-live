'use client';
import Script from 'next/script';
import { useEffect, useState } from 'react';

/**
 * Google アナリティクス 4（GA4）。
 * - 公開ページ（app/(site) の中）だけで読み込む。管理画面・ログイン画面（入り口のURLは秘密）には入れない
 * - 本番（www.evenow.jp）で開いたときだけ計測する（ローカル・プレビューでは読み込まない）
 * - Google タグ（gtag.js）は1回だけ読み込む（Google タグマネージャーは使っていない＝二重計測にならない）
 * - ページの移動（画面を読み直さない移動）は、GA4 の拡張計測「ブラウザの履歴イベントに基づくページの変更」で自動で数える（初期設定でオン）
 * - 個人を特定する情報は送らない：Google シグナル・広告の個人化はオフ、投稿の内容・位置・匿名IDは送らない。IP アドレスは GA4 側で保存されない
 */
const GA_ID = 'G-M8TKKQE5ZX';
const PROD_HOST = 'www.evenow.jp';

export default function Analytics() {
  const [on, setOn] = useState(false);
  // 運営者・確認用の端末（evenow_staff の印）は計測しない
  useEffect(() => { setOn(location.hostname === PROD_HOST && !/(^|;\s*)evenow_staff=1/.test(document.cookie) && !/EvenowCheck/.test(navigator.userAgent)); }, []);
  if (!on) return null;
  return (
    <>
      <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} strategy="afterInteractive" />
      <Script id="ga4" strategy="afterInteractive">{`
        window.dataLayer = window.dataLayer || [];
        function gtag(){dataLayer.push(arguments);}
        if (!window.__evenowGa) {
          window.__evenowGa = true;
          gtag('js', new Date());
          gtag('config', '${GA_ID}', { allow_google_signals: false, allow_ad_personalization_signals: false });
        }
      `}</Script>
    </>
  );
}
