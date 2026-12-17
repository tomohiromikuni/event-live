'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { xIntent } from '@/lib/share';

/** X の投稿画面を開くリンク。押した時点で下書きを「投稿済み」にする（運営者の依頼 2026-12） */
export function XPostLink({ id, text, className, children }: { id: number; text: string; className?: string; children: React.ReactNode }) {
  const router = useRouter();
  const [done, setDone] = useState(false);
  return (
    <a href={xIntent(text)} target="_blank" rel="noopener noreferrer" className={className}
      onClick={() => {
        setDone(true);
        fetch(`/admin/x-done?id=${id}`, { method: 'POST', keepalive: true }).then(() => setTimeout(() => router.refresh(), 1500)).catch(() => {});
      }}>
      {done ? '済みにしました' : children}
    </a>
  );
}
