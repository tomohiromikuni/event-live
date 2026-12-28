'use client';
import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import VenueFloor, { FloorBadge, FloorFacts, floorTitle, usePanZoom, type FloorPin } from '@/components/VenueFloor';
import { floorIcon, floorSex } from '@/lib/venueFloor';
import type { Floor } from '@/lib/venueFloor';
import type { FloorOriginal } from '@/lib/floorOriginals';

const none = () => {};
/** 元の図の幅（画面の中の単位）。大きめにして、字が読める所まで拡大できるように */
const W = 1600;

/** 図を1枚、指で動かせる枠に入れる */
function Board({ src, ratio }: { src: string; ratio: number }) {
  const h = Math.round(W * ratio), [all, setAll] = useState(true);
  const pz = usePanZoom(W, h, setAll, none);
  return (
    <div className="vf-box">
      <div className="vf-scroll" ref={pz.box} role="group" aria-label="元の図">
        <div className="vf-canvas whole" ref={pz.canvas} style={{ '--w': `${W}px`, '--h': `${h}px` } as CSSProperties}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt="会場の公式の図" referrerPolicy="no-referrer" draggable={false} />
        </div>
      </div>
      {!all && <button type="button" className="vf-whole" onClick={pz.whole}>全体を見る</button>}
    </div>
  );
}

/** PDF の1ページを絵にする（この端末の中だけ） */
async function drawPdf(url: string, page: number): Promise<string> {
  const pdf = await import('pdfjs-dist/legacy/build/pdf.mjs');
  pdf.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).toString();
  const task = pdf.getDocument({ url, disableRange: true, disableStream: true, cMapUrl: '/pdfjs/', cMapPacked: true });
  try {
    const pg = await (await task.promise).getPage(page), one = pg.getViewport({ scale: 1 });
    const viewport = pg.getViewport({ scale: 3200 / Math.max(one.width, one.height) });
    const c = document.createElement('canvas');
    c.width = Math.round(viewport.width); c.height = Math.round(viewport.height);
    await pg.render({ canvasContext: c.getContext('2d')!, viewport }).promise;
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/png'));
    if (!blob) throw new Error('blob');
    return URL.createObjectURL(blob);
  } finally { void task.destroy(); }
}

function Original({ o, src }: { o: FloorOriginal; src: string }) {
  const [img, setImg] = useState<{ src: string; ratio: number } | 'wait' | 'ng'>('wait');
  useEffect(() => {
    let on = true, made = '';
    void (async () => {
      try {
        if (o.pdf) made = await drawPdf(src, o.pdf);
        const im = new Image(); im.referrerPolicy = 'no-referrer'; im.src = made || src;
        await new Promise((ok, ng) => { im.onload = ok; im.onerror = ng; });
        const iw = im.naturalWidth || 1, ih = im.naturalHeight || 1;
        if (o.turn) { // 中継を通した画像だけ（ほかのサイトの画像は絵に写せない）
          const c = document.createElement('canvas'), g = c.getContext('2d')!;
          c.width = ih; c.height = iw;
          g.translate(ih, 0); g.rotate(Math.PI / 2); g.drawImage(im, 0, 0);
          if (on) setImg({ src: c.toDataURL('image/png'), ratio: iw / ih });
          return;
        }
        if (on) setImg({ src: made || src, ratio: (ih / iw) * (o.crop ?? 1) });
      } catch { if (on) setImg('ng'); }
    })();
    return () => { on = false; if (made) URL.revokeObjectURL(made); };
  }, [o, src]);
  if (typeof img === 'object') return <Board src={img.src} ratio={img.ratio} />;
  return <div className="vf-box fc-msg"><p>{img === 'wait' ? '読み込んでいます…' : <>図を開けませんでした。<br />下の「公式サイトで見る」から確かめてください。</>}</p></div>;
}

export default function FloorCompare({ floor, originals }: { floor: Floor; originals: FloorOriginal[] }) {
  const [level, setLevel] = useState(floor.first ?? floor.levels[0]), [sel, setSel] = useState<number | null>(null), [nth, setNth] = useState(0);
  const change = useCallback((n: number) => { setLevel(n); setSel(null); setNth(0); }, []);
  const pins: FloorPin[] = floor.toilets.map((t, i) => ({
    id: i + 1, x: t.x, y: t.y, side: t.side, level: t.floor, title: t.name, label: t.short, sex: floorSex(t),
    html: `<span class="mk s-${floorSex(t)}" style="border-color:${sel === i + 1 ? '#f59e0b' : '#94a3b8'}">${floorIcon(floorSex(t))}</span>`,
  }));
  const list = originals.map((o, i) => ({ o, i })).filter(({ o }) => !o.levels || o.levels.includes(level));
  const now = list[Math.min(nth, list.length - 1)], t = sel ? floor.toilets[sel - 1] : null;
  return (
    <div className="fc">
      <section className="fc-side">
        <p className="fc-cap"><b>イベナウの図</b></p>
        <VenueFloor floor={floor} pins={pins} lang="ja" onPick={setSel} onLevel={change} />
        <div className="fc-pick">{t ? <><p><FloorBadge toilet={t} lang="ja" /> <b>{floorTitle(t.name)}</b></p><FloorFacts toilet={t} lang="ja" /></> : <p className="fc-tip">トイレの印を押すと、名前と設備が出ます。</p>}</div>
      </section>
      <section className="fc-side">
        <p className="fc-cap"><b>元の図</b><a href={floor.posted?.startsWith('http') ? floor.posted : floor.guide} target="_blank" rel="noopener noreferrer">{floor.posted?.startsWith('http') ? '案内図の写真が載っているページ' : '公式サイトで見る'} ↗</a></p>
        {list.length > 1 && <div className="vf-jump four">{list.map((x, i) => <button key={x.i} type="button" className={now === x ? 'on' : ''} onClick={() => setNth(i)}>{x.o.label}</button>)}</div>}
        {now ? <Original key={now.i} o={now.o} src={now.o.via ? `/admin/m/floors/src?k=${floor.key}&i=${now.i}` : now.o.url} />
          : <div className="vf-box fc-msg">{floor.posted && !floor.posted.startsWith('http') ? <p>この会場は、送ってもらった「館内に掲示の案内図」の写真をもとにしました。<br />写真はイベナウに置いていないので、お手元の写真と見くらべてください。</p> : floor.posted ? <p>この会場は公式サイトに図がありません。館内に掲示されている案内図をもとにしました。<br />上のページ（個人のブログ）の写真と見くらべてください。</p> : <p>この会場は、公式サイトが外からの読み取りを断っているため、ここには出せません。<br />上の「公式サイトで見る」から開いてください。</p>}</div>}
      </section>
    </div>
  );
}
