'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { lp, makeTx, type Lang } from '@/lib/i18n';

type Item = { slug: string; name: string; place: string; start: string; end: string; ongoing: boolean; genre: string };

const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;

/**
 * 検索欄（予測候補つき）。打った文字に合わせて、登録済みのイベントを開催中から順に出す。
 * 候補を押すとそのイベントのページへ。Enter（候補を選んでいなければ）はいつもどおり検索結果へ。
 */
export default function SearchSuggest({ defaultValue = '', placeholder, label, lang = 'ja' }: { defaultValue?: string; placeholder: string; label: string; lang?: Lang }) {
  const en = lang !== 'ja';
  const tx = makeTx(lang);
  const [value, setValue] = useState(defaultValue);
  const [items, setItems] = useState<Item[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seq = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);
  // 候補は、ページのいちばん上のレイヤー（body の直下）に、入力欄のすぐ下へ出す。
  // ピンクの枠（はみ出しを隠す）に切られたり、枠の文字の飾りを引き継いで文字が崩れたりしないように（2026-12 修正）
  const [pos, setPos] = useState<{ top: number; left: number; width: number; maxH: number } | null>(null);
  const show = open && items.length > 0;
  useLayoutEffect(() => {
    if (!show) return;
    const place = () => {
      const el = inputRef.current; if (!el) return;
      const r = el.getBoundingClientRect();
      const vv = window.visualViewport;
      const bottom = vv ? vv.offsetTop + vv.height : window.innerHeight; // キーボードを除いた見えている下のふち
      const top = r.bottom + 6;
      setPos({ top: top + window.scrollY, left: r.left + window.scrollX, width: r.width, maxH: Math.min(300, Math.max(160, bottom - top - 10)) }); // 大きくなりすぎないよう高さは300pxまで（約5件・続きは候補の中でスクロール）
    };
    place();
    const vv = window.visualViewport;
    window.addEventListener('scroll', place, { passive: true }); window.addEventListener('resize', place);
    vv?.addEventListener('resize', place); vv?.addEventListener('scroll', place);
    return () => { window.removeEventListener('scroll', place); window.removeEventListener('resize', place); vv?.removeEventListener('resize', place); vv?.removeEventListener('scroll', place); };
  }, [show, items.length]);

  function load(text: string) {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const my = ++seq.current;
      try {
        const res = await fetch(`/api/suggest?q=${encodeURIComponent(text)}${en ? `&lang=${lang}` : ''}`);
        const d = (await res.json()) as { items: Item[] };
        if (my === seq.current) { setItems(d.items); setActive(-1); }
      } catch { /* 候補が出ないだけ */ }
    }, 120);
  }
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  function go(it: Item) { setOpen(false); router.push(`${lp(lang)}/events/${it.slug}`); }

  return (
    <div className="suggest-wrap">
      <input ref={inputRef} name="q" type="search" enterKeyHint="search" autoCorrect="off" value={value} placeholder={placeholder} aria-label={label} autoComplete="off"
        role="combobox" aria-expanded={open && items.length > 0} aria-controls="suggest-list" aria-autocomplete="list"
        onChange={(e) => { setValue(e.target.value); setOpen(true); load(e.target.value); }}
        onFocus={() => {
          setOpen(true); load(value);
          // スマホ：入力欄を画面の上のほうへ寄せて、キーボードの上に候補が全部見えるようにする
          if (window.innerWidth < 700) setTimeout(() => { const el = inputRef.current; if (!el) return; const y = el.getBoundingClientRect().top + window.scrollY - 76; if (Math.abs(window.scrollY - y) > 8) window.scrollTo({ top: y, behavior: 'smooth' }); }, 250);
        }}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (!open || !items.length) return;
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, items.length - 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, -1)); }
          else if (e.key === 'Enter' && active >= 0 && !e.nativeEvent.isComposing) { e.preventDefault(); go(items[active]); }
          else if (e.key === 'Escape') setOpen(false);
        }} />
      {show && pos && typeof document !== 'undefined' && createPortal(
        <ul className="suggest-list suggest-layer" id="suggest-list" role="listbox" style={{ top: pos.top, left: pos.left, width: pos.width, maxHeight: pos.maxH }}>
          {!value.trim() && <li className="suggest-head" aria-hidden>{en ? tx('Happening now & soon') : '開催中・近日のイベント'}</li>}
          {items.map((it, i) => (
            <li key={it.slug} role="option" aria-selected={i === active}>
              <button type="button" className={`suggest-item ${i === active ? 'on' : ''}`} onMouseDown={(e) => e.preventDefault()} onClick={() => go(it)}>
                <span className="si-name">{it.name}</span>
                <span className="si-sub">{it.ongoing ? <span className="si-live">{en ? tx('● Now') : '● 開催中'}</span> : <span>{md(it.start)}{it.end !== it.start ? `〜${md(it.end)}` : ''}</span>}{it.place && <span>・{it.place}</span>}</span>
              </button>
            </li>
          ))}
        </ul>,
        document.body,
      )}
    </div>
  );
}
