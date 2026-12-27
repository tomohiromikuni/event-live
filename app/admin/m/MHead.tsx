import Link from 'next/link';
import { BubbleMark } from '@/components/Logo';

/** スマホ管理の共通ヘッダー。ホームはロゴ＋「管理ページ」、下のページはロゴの代わりに「‹ 戻る」（バージョンはフッター＝layout.tsx） */
export default function MHead({ back }: { back?: boolean | string }) {
  return (
    <header className="am-head">
      {back ? (
        <Link href={typeof back === 'string' ? back : '/admin/m'} className="am-back am-back-top">‹ 戻る</Link>
      ) : (
        <div className="am-brand">
          <a href="/" className="am-logo"><BubbleMark size={34} />イベナウ！</a>
          <span className="am-pill">管理ページ</span>
        </div>
      )}
    </header>
  );
}
