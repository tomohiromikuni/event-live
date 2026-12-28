'use client';
import { useEffect, useRef, useState } from 'react';
import type { Lang } from '@/lib/i18n';

/**
 * 初めて投稿するときに1回だけ出す確認（案B・運営者の判断 2026-12-28）：非公式のサイトで、見たままを教え合う場所だと伝える。
 * 見るだけの人には出さない。「投稿する」を押したことは、この端末の中だけに覚える（サーバーには送らない）。どのイベントでも、もう出さない。
 */
const KEY = 'evenow_first_post';
let ok = false; // 端末に覚えられない設定でも、開いているあいだは1回だけ
let show: ((done: (v: boolean) => void) => void) | null = null;

/** 投稿を送る前に呼ぶ。もう確認した人はすぐ true。「やめる」なら false */
export function askFirst(): Promise<boolean> {
  try { ok ||= localStorage.getItem(KEY) === '1'; } catch { /* 覚えられない設定 */ }
  if (ok || !show) return Promise.resolve(true);
  return new Promise((r) => show!(r));
}

const T: Record<Lang, [string, string, string, string, string]> = {
  ja: ['投稿ありがとうございます！', 'ここは、来場者どうしで教え合う\n非公式のサイトです。', 'いま見たままの様子を教えてください。', 'この内容で投稿する', 'やめる'],
  en: ['Thanks for sharing!', 'This is an unofficial site where visitors help each other.', 'Please report only what you see right now.', 'Post this', 'Cancel'],
  zh: ['感谢您的分享！', '这是由到场者互相分享信息的非官方网站。', '请如实告诉我们您现在看到的情况。', '发布', '取消'],
  'zh-tw': ['感謝您的分享！', '這是由到場者互相分享資訊的非官方網站。', '請如實告訴我們您現在看到的情況。', '發布', '取消'],
  ko: ['공유해 주셔서 감사합니다!', '방문객끼리 서로 알려 주는 비공식 사이트입니다.', '지금 본 그대로의 상황을 알려 주세요.', '이대로 올리기', '취소'],
  vi: ['Cảm ơn bạn đã chia sẻ!', 'Đây là trang không chính thức để khách tham dự giúp đỡ nhau.', 'Hãy cho biết đúng tình hình bạn thấy lúc này.', 'Đăng', 'Hủy'],
};

export default function FirstPost({ lang }: { lang: Lang }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [done, setDone] = useState<((v: boolean) => void) | null>(null);
  useEffect(() => {
    show = (r) => setDone((prev: ((v: boolean) => void) | null) => { prev?.(false); return r; });
    return () => { show = null; };
  }, []);
  useEffect(() => { if (done && !ref.current?.open) ref.current?.showModal(); }, [done]);
  const end = (v: boolean) => {
    if (v) { ok = true; try { localStorage.setItem(KEY, '1'); } catch { /* 覚えられない設定 */ } }
    ref.current?.close(); done?.(v); setDone(null);
  };
  const [h, a, b, yes, no] = T[lang];
  return (
    <dialog ref={ref} className="fp" aria-labelledby="fp-h" onCancel={(ev) => { ev.preventDefault(); end(false); }} onKeyDown={(ev) => ev.stopPropagation()} onClick={(ev) => { if (ev.target === ref.current) end(false); }}>
      <div><p id="fp-h">{h}</p><p>{a}<br /><b>{b}</b></p>
        <button type="button" className="fp-y" onClick={() => end(true)}>{yes}</button>
        <button type="button" className="fp-n" onClick={() => end(false)}>{no}</button></div>
    </dialog>
  );
}
