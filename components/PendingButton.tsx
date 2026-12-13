'use client';
import { useFormStatus } from 'react-dom';

/** 押したら「実行中…」に変わり、終わるまで押せないボタン（管理画面の時間がかかる処理用） */
export default function PendingButton({ children, pending: pendingText, className = 'btn sm' }: { children: React.ReactNode; pending: string; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button className={className} disabled={pending} aria-busy={pending}>
      {pending ? <><span className="spin" aria-hidden="true" /> {pendingText}</> : children}
    </button>
  );
}
