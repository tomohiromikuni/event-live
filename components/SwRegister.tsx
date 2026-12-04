'use client';
import { useEffect } from 'react';

/**
 * 電波が弱いときでも、一度開いたイベントのページを開けるようにする（public/sw.js）。
 * 公開ページだけで登録する（管理画面には入れない）。開発中（next dev）は登録しない。
 * 初めて開いたページの部品は Service Worker が動く前に読み込まれるので、一覧を渡して控えてもらう。
 */
export default function SwRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    const go = () => {
      navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready).then((reg) => {
        const assets = performance.getEntriesByType('resource').map((e) => e.name)
          .concat(Array.from(document.querySelectorAll<HTMLScriptElement>('script[src]')).map((s) => s.src))
          .concat(Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"][href]')).map((l) => l.href));
        reg.active?.postMessage({ type: 'warm', assets: [...new Set(assets)] });
      }).catch(() => { /* 使えないブラウザではふつうに動く */ });
    };
    // 表示の邪魔をしないよう、読み込みが終わってから
    if (document.readyState === 'complete') go(); else window.addEventListener('load', go, { once: true });
  }, []);
  return null;
}
