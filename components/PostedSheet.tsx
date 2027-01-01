'use client';
import Ico from '@/components/Ico';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { GoodsReport } from '@/lib/goods';
import { clockTime, levelColor } from '@/lib/freshness';
import { Confetti, useSwipeClose } from './sheetBits';
import UndoPost, { deletePost, tellUndone } from './UndoPost';

/**
 * グッズ・入場／参拝の列・帰りの駅と出口・ロッカーの「投稿ありがとうございます！」（運営者の依頼 2026-12-31：トイレ・駐車場のお礼の画面と同じ感じで）。
 * 6秒で自動的に閉じる（触ったら閉じない）。人数を聞くとき（ask）は、選ぶ前に消えないよう自動では閉じない。
 */
export default function PostedSheet({ event, what, r, label = r.label, ask = false, topic, undo, onUndone, onClose, children }: { /** 「会場にいる方へ」の質問（取り消したら✅を外す） */ topic?: string; /** まとめて取り消すとき（売り切れ）。無ければ、この投稿を消す */ undo?: () => Promise<boolean>; /** 取り消したあと（カードを投稿の前に戻す） */ onUndone: () => void; event: string; what: string; r: GoodsReport; label?: string; ask?: boolean; onClose: () => void; children?: ReactNode }) {
  const [hold, setHold] = useState(ask);
  const swipe = useSwipeClose(onClose), close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useEffect(() => { if (hold) return; const t = setTimeout(() => close.current(), 6000); return () => clearTimeout(t); }, [hold]);
  useEffect(() => {
    const b = document.body.style, prev = b.overflow; b.overflow = 'hidden';
    const off = () => close.current(), esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); off(); } };
    addEventListener('keydown', esc, true); addEventListener('evenow:toilet', off); // 「トイレへ」を押したら閉じて、そのまま移る
    return () => { b.overflow = prev; removeEventListener('keydown', esc, true); removeEventListener('evenow:toilet', off); };
  }, []);
  const when = `${new Date(r.created_at).toLocaleDateString('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', weekday: 'short' })} ${clockTime(r.created_at)}`;
  return createPortal(
    <div className="posted">
      <div className="sheet-backdrop" onClick={onClose} />
      <Confetti />
      <div className="sheet thanks" role="dialog" aria-modal="true" aria-label="投稿ありがとうございます" onPointerDown={() => setHold(true)} {...swipe}>
        <div className="sheet-grip" />
        <div className="sheet-xbar"><button type="button" className="sheet-x" aria-label="閉じる" onClick={onClose}>✕</button></div>
        <div className={hold ? 'thanks-timer off' : 'thanks-timer'} aria-hidden />
        <h3><span className="pop"><Ico n="thanks" /></span>ありがとうございます！</h3>
        <p className="thanks-lead">あなたの投稿で、みんなが助かります。</p>
        <dl className="thanks-detail">
          <div><dt>イベント</dt><dd>{event}</dd></div>
          <div><dt>投稿内容</dt><dd>{what}：<strong style={{ color: levelColor(r.level) }}>{label}</strong></dd></div>
          <div><dt>投稿日時</dt><dd>{when}</dd></div>
        </dl>
        <UndoPost run={async () => { if (!(await (undo ? undo() : deletePost('goods', r.id)))) return false; onUndone(); tellUndone({ kind: 'goods', id: r.id, topic }); return true; }} />
        {children}
        <div className="thanks-actions"><button type="button" className="btn ghost" onClick={onClose}>閉じる</button></div>
      </div>
    </div>, document.body);
}

/** カードに残す1行（押すと、お礼の画面＝人数・共有をもう一度開く） */
export function PostedLine({ onOpen }: { onOpen: () => void }) {
  return <p className="gd-q gd-done"><span>✅ 投稿しました</span><button type="button" onClick={onOpen}>内容・共有 ›</button></p>;
}
