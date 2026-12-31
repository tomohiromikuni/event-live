'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { xIntent } from '@/lib/share';

/** X の投稿画面を開くリンク。押した時点で「投稿済み」にする（運営者の依頼 2026-12）。id＝下書き、event＋seen＝「今日の投稿」のイベントと、文面に載せたいちばん新しい投稿の時刻 */
export function XPostLink({ id, event, seen, again, text, className, children }: { id?: number; event?: number; seen?: number; /** よく見られているイベントを、もう一度 */ again?: boolean; text: string; className?: string; children: React.ReactNode }) {
  const router = useRouter();
  const [done, setDone] = useState(false);
  return (
    <a href={xIntent(text)} target="_blank" rel="noopener noreferrer" className={className}
      onClick={() => {
        setDone(true);
        fetch(`/admin/x-done?${event ? `event=${event}&${again ? 'again=1' : `seen=${seen ?? 0}`}` : `id=${id}`}`, { method: 'POST', keepalive: true, body: again ? text : undefined }).then(() => setTimeout(() => router.refresh(), 1500)).catch(() => {});
      }}>
      {done ? '済みにしました' : children}
    </a>
  );
}
