'use client';
import { useEffect, useRef, useState } from 'react';
import type { Lang } from '@/lib/i18n';

/**
 * お礼の画面の「取り消す」（運営者の判断 2027-01-01・v32.1：初めての投稿の前に出していた確認画面をやめ、押したらすぐ投稿にした代わり）。
 * 消せるのは自分のブラウザの投稿だけ（/api/reports・/api/goods の DELETE）。サイトの説明（非公式・見たままを）もここに小さく。
 */
export type Undone = { kind: 'reports' | 'goods'; id: number; /** 「会場にいる方へ」の質問（✅を外す） */ topic?: string };
const EVENT = 'evenow:undone', gone = new Set<string>();
/** もう取り消した投稿か（サーバーの短い控えに残っていても、画面に戻さない） */
export const isUndone = (kind: Undone['kind'], id: number) => gone.has(`${kind}:${id}`);
export const markUndone = (kind: Undone['kind'], id: number) => { gone.add(`${kind}:${id}`); };
export function tellUndone(d: Undone) { markUndone(d.kind, d.id); dispatchEvent(new CustomEvent(EVENT, { detail: d })); }
export function useUndone(cb: (d: Undone) => void) {
  const f = useRef(cb);
  useEffect(() => { f.current = cb; });
  useEffect(() => { const on = (ev: Event) => f.current((ev as CustomEvent<Undone>).detail); addEventListener(EVENT, on); return () => removeEventListener(EVENT, on); }, []);
}
export async function deletePost(kind: Undone['kind'], id: number): Promise<boolean> {
  try { return ((await (await fetch(`/api/${kind}`, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) })).json()) as { ok: boolean }).ok; } catch { return false; }
}

const T: Record<Lang, [string, string, string]> = {
  ja: ['来場者どうしで教え合う非公式のサイトです。見たままを教えてください。', '取り消す', '取り消せませんでした。もう一度押してください'],
  en: ['An unofficial site where visitors help each other. Please report only what you see.', 'Undo', 'Could not undo. Please try again'],
  zh: ['这是由到场者互相分享信息的非官方网站。请如实告诉我们您看到的情况。', '撤销', '无法撤销，请再试一次'],
  'zh-tw': ['這是由到場者互相分享資訊的非官方網站。請如實告訴我們您看到的情況。', '撤銷', '無法撤銷，請再試一次'],
  ko: ['방문객끼리 서로 알려 주는 비공식 사이트입니다. 본 그대로 알려 주세요.', '취소하기', '취소하지 못했습니다. 다시 눌러 주세요'],
  vi: ['Trang không chính thức để khách tham dự giúp đỡ nhau. Hãy cho biết đúng những gì bạn thấy.', 'Hoàn tác', 'Không hoàn tác được. Vui lòng thử lại'],
};
const DONE: Record<Lang, string> = { ja: '投稿を取り消しました', en: 'Your post was removed', zh: '已撤销发布', 'zh-tw': '已撤銷發布', ko: '게시를 취소했습니다', vi: 'Đã hủy bài đăng' };
export const undoneText = (lang: Lang) => DONE[lang];
/** run＝投稿を消して、消せたかを返す（画面を閉じるのは呼ぶ側） */
export default function UndoPost({ lang = 'ja', run }: { lang?: Lang; run: () => Promise<boolean> }) {
  const [busy, setBusy] = useState(false), [bad, setBad] = useState(false), [note, label, err] = T[lang];
  return (
    <div className="undo"><p>{note}</p>
      <button type="button" disabled={busy} onClick={async () => { setBusy(true); setBad(false); if (!(await run())) { setBad(true); setBusy(false); } }}>{label}</button>
      {bad && <p className="gd-err" role="alert">{err}</p>}</div>
  );
}
