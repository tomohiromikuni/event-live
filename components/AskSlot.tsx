'use client';
import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** ライブのページの「会場にいる方へ」の枠（components/LivePage.tsx）。投稿のボタンは、各カードの中身のまま、この枠の中に出す（v29.2） */
export const slotId = (topic: string) => `ask-${topic}`;
/** to が無いとき（ライブ以外のページ）は、その場に出す */
export default function AskSlot({ to, children }: { to?: string; children: ReactNode }) {
  const [el, setEl] = useState<HTMLElement | null>(null);
  useEffect(() => { if (to) setEl(document.getElementById(slotId(to))); }); // 枠ができる・変わるのに合わせる（同じなら何も起きない）
  return !to ? <>{children}</> : el ? createPortal(children, el) : null;
}
/** 1つ投稿し終わった合図（お礼の画面を閉じたとき）。stay＝次の質問へ進まない */
export const ASKED = 'evenow:asked';
export const tellAsked = (topic: string, stay = false) => { dispatchEvent(new CustomEvent(ASKED, { detail: { topic, stay } })); };
