'use client';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Story } from '@/lib/sns/story';
import { storyImage } from '@/lib/storyImage';

const KEY = 'evenow_story_done';
const load = (): string[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { return []; } };

/** インスタのストーリーズ用の画像（運営者の依頼 2026-12-31）：押す → 画像を見る → 「インスタに出す」で共有の画面。URLも一緒にコピーする。出したものはこの端末に印を付ける */
export default function StoryButton({ id, story, className = 'am-ibtn' }: { id: string; story: Story; className?: string }) {
  const [feed, setFeed] = useState(false); // ふつうの投稿（画像4:5＋文）
  const [open, setOpen] = useState(false), [file, setFile] = useState<File | null>(null), [src, setSrc] = useState(''), [msg, setMsg] = useState(''), [done, setDone] = useState(false);
  useEffect(() => { setDone(load().includes(id)); }, [id]);
  useEffect(() => {
    if (!open) return;
    let on = true, u = '';
    setMsg('');
    storyImage(story, feed).then((f) => { if (!on) return; if (!f) { setMsg('画像を作れませんでした'); return; } u = URL.createObjectURL(f); setFile(f); setSrc(u); }).catch(() => { if (on) setMsg('画像を作れませんでした'); });
    return () => { on = false; if (u) URL.revokeObjectURL(u); setFile(null); setSrc(''); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, feed]);
  const copy = () => navigator.clipboard?.writeText(feed ? story.caption : story.url).then(() => true, () => false) ?? Promise.resolve(false);
  const mark = () => { setDone(true); try { localStorage.setItem(KEY, JSON.stringify([...load().filter((x) => x !== id), id].slice(-300))); } catch { /* 覚えられない端末 */ } };
  async function go() {
    if (!file) return;
    const what = feed ? '投稿文' : 'URL', c = copy(); // 待たずに共有の画面を開く（iPhone は待つと開けない）
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); mark(); setMsg((await c) ? `${what}もコピーしてあります` : ''); return; } catch (e) { if ((e as Error).name === 'AbortError') return; }
    }
    const a = document.createElement('a'); a.href = src; a.download = file.name; a.click(); mark();
    setMsg(`画像を保存しました${(await c) ? `・${what}もコピーしました` : ''}。インスタを開いて選んでください`);
  }
  return (
    <>
      <button type="button" className={`${className}${done ? ' done' : ''}`} onClick={() => setOpen(true)}>{done ? '✅ インスタ済' : 'インスタ'}</button>
      {open && createPortal(<>
        <div className="sheet-backdrop" onClick={() => setOpen(false)} />
        <div className="sheet st-sheet" role="dialog" aria-modal="true" aria-label="インスタ用の画像">
          <div className="st-head"><b>インスタ用の画像</b><button type="button" aria-label="閉じる" onClick={() => setOpen(false)}>✕</button></div>
          <div className="st-tab" role="group" aria-label="出し方"><button type="button" aria-pressed={!feed} onClick={() => setFeed(false)}>ストーリーズ</button><button type="button" aria-pressed={feed} onClick={() => setFeed(true)}>ふつうの投稿</button></div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <div className={`st-img${feed ? ' feed' : ''}`}>{src ? <img src={src} alt={`${story.name}のインスタ用の画像`} /> : <p>{msg || '作っています…'}</p>}</div>
          <button type="button" className="st-go" disabled={!file} onClick={() => void go()}>インスタに出す</button>
          <p className="st-how">{msg && src ? <b>{msg}</b> : feed ? <>Instagram → <b>投稿</b> を選んだら、文の欄に<b>貼り付け</b>（投稿文はコピー済み）てください</> : <>Instagram → ストーリーズ を選んだら、<b>スタンプの「リンク」にURLを貼り付け</b>（コピー済み）て、下の空いている所に置いてください</>}</p>
          <button type="button" className="st-url" onClick={() => void copy().then((ok) => setMsg(ok ? `${feed ? '投稿文' : 'URL'}をコピーしました` : 'コピーできませんでした'))}>{feed ? '📋 投稿文をコピー' : '🔗 URLをもう一度コピー'}</button>
          {feed && <p className="st-cap">{story.caption}</p>}
        </div>
      </>, document.body)}
    </>
  );
}
