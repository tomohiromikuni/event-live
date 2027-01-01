'use client';
import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** ほかのカードの中の決まった場所に出す（「入場が始まった」を、入場の列のカードの中に） */
export const slotId = (topic: string) => `ask-${topic}`;
export default function AskSlot({ to, children }: { to: string; children: ReactNode }) {
  const [el, setEl] = useState<HTMLElement | null>(null);
  useEffect(() => { setEl(document.getElementById(slotId(to))); }); // 場所ができる・変わるのに合わせる（同じなら何も起きない）
  return el ? createPortal(children, el) : null;
}
