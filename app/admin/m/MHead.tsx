import Link from 'next/link';
import { APP_VERSION } from '@/lib/version';
import { BubbleMark } from '@/components/Logo';

/** スマホ管理の共通ヘッダー。ホームはロゴ＋「管理ページ」＋バージョン、下のページはロゴの代わりに「‹ 戻る」＋バージョン */
export default function MHead({ back }: { back?: boolean }) {
  return (
    <header className="am-head">
      {back ? (
        <Link href="/admin/m" className="am-back am-back-top">‹ 戻る</Link>
      ) : (
        <div className="am-brand">
          <a href="/" className="am-logo"><BubbleMark size={34} />イベナウ！</a>
          <span className="am-pill">管理ページ</span>
        </div>
      )}
      <span className="am-meta">v{APP_VERSION}</span>
    </header>
  );
}
