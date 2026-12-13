import { APP_VERSION } from '@/lib/version';
import Link from 'next/link';
import { BubbleMark } from '@/components/Logo';

/** スマホ管理の共通ヘッダー：ロゴ＋「管理ページ」＋バージョン（どのページでも同じ）。下のページは右に「‹ 戻る」 */
export default function MHead({ back }: { back?: boolean }) {
  return (
    <header className="am-head">
      <div className="am-brand">
        <a href="/" className="am-logo"><BubbleMark size={34} />イベナウ！</a>
        <span className="am-pill">管理ページ</span>
      </div>
      <div className="am-head-r">
        <span className="am-meta">v{APP_VERSION}</span>
        {back && <Link href="/admin/m" className="am-back">‹ 戻る</Link>}
      </div>
    </header>
  );
}
