import { APP_VERSION } from '@/lib/version';
import { BubbleMark } from '@/components/Logo';

/** スマホ管理の共通ヘッダー：ロゴ＋「管理ページ」＋バージョン（どのページでも同じ） */
export default function MHead() {
  return (
    <header className="am-head">
      <div className="am-brand">
        <a href="/" className="am-logo"><BubbleMark size={34} />イベナウ！</a>
        <span className="am-pill">管理ページ</span>
      </div>
      <span className="am-meta">v{APP_VERSION}</span>
    </header>
  );
}
