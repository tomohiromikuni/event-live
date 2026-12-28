'use client';
import { askFirst } from './FirstPost';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { badCount, GOODS_BAD, GOODS_SIZES, ITEM_OPTIONS, goodsGroups, itemState, partLabel, similarPast, type GoodsItem, type GoodsReport, type ItemState, type PastGoods } from '@/lib/goods';
import { clockTime, levelColor, relTime } from '@/lib/freshness';
import GoodsShare, { type GoodsShareInfo } from './GoodsShare';
import ToiletAsk from './ToiletAsk';

type Mine = Record<string, { value: string; size: string }>;
/**
 * 商品ごとの「まだある／残りわずか／売り切れ」（運営者の依頼 2026-12-28・v23.80）。行を押すとボタンが開く。商品名は公式に載っているものだけ・写真は使わない。
 * 商品が多いとき（9点以上か分類あり）は分類ごとに折りたたみ、売り切れ・残りわずかはいちばん上にまとめる。開催日より前は一覧だけ。
 */
export default function GoodsItems({ eventId, shops, items, link, pickOnly, initial, serverNow, open, share, past, toilet, tip }: { /** 1＝来場者が書いた商品だけ・2＝公式の一覧に足した */ tip: number; eventId: number; shops: string[]; items: GoodsItem[]; link: string; pickOnly: boolean; initial: GoodsReport[]; serverNow: number; open: boolean; share: GoodsShareInfo; past: PastGoods | null; toilet: boolean }) {
  const [list, setList] = useState(initial);
  const [now, setNow] = useState(serverNow);
  const [skew] = useState(() => (typeof window === 'undefined' ? 0 : serverNow - Date.now()));
  const [shop, setShop] = useState(shops[0] ?? '');
  const [at, setAt] = useState(''); // 開いている商品
  const [asking, setAsking] = useState(''); // 「売り切れ」を押して、サイズを選ぶ前の商品
  const [mine, setMine] = useState<Mine>({}); // 自分の答え（売り場／商品）
  const [last, setLast] = useState<GoodsReport | null>(null); // 自分がいま投稿した売り切れ（X・インスタ用）
  const [posted, setPosted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const router = useRouter();
  const [gone, setGone] = useState(''); // 「誤った情報」が集まって消えた商品
  const [more, setMore] = useState(false);
  const groups = goodsGroups(items), key = (n: string) => `${shop}／${n}`;

  useEffect(() => {
    const on = (ev: Event) => {
      const d = (ev as CustomEvent<{ goods: GoodsReport[]; now: number }>).detail;
      setList((prev) => [...prev.filter((r) => !d.goods.some((x) => x.id === r.id) && d.now - r.created_at < 30_000), ...d.goods]);
      setNow(d.now);
    };
    addEventListener('evenow:goods', on);
    const t = setInterval(() => setNow(Date.now() + skew), 15_000);
    return () => { removeEventListener('evenow:goods', on); clearInterval(t); };
  }, [skew]);

  /** value が空なら取り消し */
  async function send(item: string, value: string, size = '') {
    if (busy || !(await askFirst())) return;
    setBusy(true); setErr('');
    try {
      const r = (await (await fetch('/api/goods', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ eventId, shop, item, value, size }) })).json()) as { ok: boolean; error?: string; report?: GoodsReport; removed?: number; gone?: boolean };
      if (r.ok && r.gone) { // 「誤った情報」が集まって消えた
        setList((l) => l.filter((x) => !(x.shop === shop && x.item === item)));
        setMine((m) => { const n = { ...m }; delete n[key(item)]; return n; });
        setGone(item); router.refresh();
      } else if (r.ok) {
        const id = r.report?.id ?? r.removed;
        setList((l) => [...(r.report ? [r.report] : []), ...l.filter((x) => x.id !== id)]);
        setMine((m) => { const n = { ...m }; if (value) n[key(item)] = { value, size }; else delete n[key(item)]; return n; });
        setAsking(''); setNow(Date.now() + skew);
        if (value && value !== GOODS_BAD.value) setPosted(true);
        if (value === 'soldout') setLast(r.report ?? null); else if (last?.item === item) setLast(null);
      } else setErr(r.error ?? '送れませんでした');
    } catch { setErr('電波が弱く、送れませんでした。もう一度押してください'); }
    setBusy(false);
  }
  const press = (x: GoodsItem, v: string) => {
    const m = mine[key(x.name)];
    if (m?.value === v) return void send(x.name, '');
    if (v === 'soldout' && x.sized) return setAsking(asking === x.name ? '' : x.name); // どのサイズかを選んだときに送る
    setAsking('');
    void send(x.name, v);
  };
  /** サイズ・種類を1つずつ（もう一度押すと外す）。全部選んだら「all」にまとめる */
  const pickOpt = (x: GoodsItem, o: string) => {
    const m = mine[key(x.name)], cur = m?.value !== 'soldout' ? [] : m.size === 'all' ? x.opts : m.size.split(',');
    const next = x.opts.filter((v) => (v === o ? !cur.includes(v) : cur.includes(v)));
    void send(x.name, next.length ? 'soldout' : '', next.length === x.opts.length ? 'all' : next.join(','));
  };

  const st = new Map(items.map((x) => [x.name, itemState(list, shop, x, now)]));
  const pill = (s?: ItemState) => {
    if (s?.sold) return <span className="gd-v"><b className={s.sold.label.endsWith('かも') ? 'may' : 'out'}>{s.sold.label.replace(/^一部(サイズ|の種類)/, '一部')}</b><small>{clockTime(s.sold.first)}〜・{s.sold.n}人</small></span>;
    if (s?.avail) return <span className="gd-v"><b className={s.avail.stale ? 'old' : undefined} style={s.avail.stale ? undefined : { background: levelColor(s.avail.level) }}>{s.avail.label}</b><small>{relTime(s.avail.at, now)}・{s.avail.n}人</small></span>;
    return <span className="gd-n">{open ? '投稿なし' : ''}</span>;
  };
  /** 「私も確認しました」（運営者の依頼 2026-12-28）：ほかの人の売り切れ・残りわずかに、同じ内容で1人分を足す。2人になると「かも」が外れる */
  const grouped = groups.length > 1 || !!groups[0]?.cat;
  const me = (x: GoodsItem) => {
    const s = st.get(x.name), sold = s?.sold, m = mine[key(x.name)];
    const v = sold ? 'soldout' : s?.avail && !s.avail.stale && s.avail.level > 0 ? 'it_few' : '';
    if (!open || !v) return null;
    const names = sold?.opts.map((o) => o.name) ?? [];
    const size = !sold || !x.sized ? '' : names.length ? (names.length === x.opts.length ? 'all' : x.opts.filter((o) => names.includes(o)).join(',')) : /^全/.test(sold.label) ? 'all' : 'some';
    const bad = badCount(list, shop, x.name), no = m?.value === GOODS_BAD.value;
    return (
      <div className="gi-mes">
        {m?.value === v ? <span className="gi-me on">✅ 投稿ずみ</span> : <button type="button" className="gi-me" disabled={busy} aria-label={`${x.name}：私も確認しました`} onClick={() => void send(x.name, v, size)}>🙋 私も確認</button>}
        <button type="button" className="gi-me bad" disabled={busy} aria-pressed={no} aria-label={`${x.name}：これは誤った情報です`} onClick={() => press(x, GOODS_BAD.value)}>👎 誤った情報{bad > 0 && ` ${bad}`}</button>
      </div>
    );
  };
  const row = (x: GoodsItem) => {
    const s = st.get(x.name), p = similarPast(x.name, past), m = mine[key(x.name)], on = at === x.name;
    const info = <span className="gi-n">{x.name}{!open && x.opts.length > 0 && <small>{x.opts.join('・')}</small>}{p && !s?.sold && <em>前回{p.item === x.name ? '' : `、似た商品（${p.item}）`}は {p.at}ごろ {p.label}の投稿</em>}</span>;
    const page = x.url && <a className="gi-a" href={x.url} target="_blank" rel="noopener noreferrer">商品ページ ↗</a>;
    if (!open) return <li key={x.name}><div className="gi-r">{info}{page}</div></li>;
    const sizes = x.sized && (asking === x.name || m?.value === 'soldout');
    return (
      <li key={x.name}>
        <button type="button" className="gi-r" aria-expanded={on} onClick={() => { setAt(on ? '' : x.name); setAsking(''); setErr(''); }}>{info}{pill(s)}<i aria-hidden>{on ? '▴' : '▾'}</i></button>
        {!!s?.sold?.opts.length && !/^全/.test(s.sold.label) && <p className="gi-o">{s.sold.opts.map((o) => <i key={o.name} className={o.n > 1 ? undefined : 'w'}>{o.name}{o.n > 1 ? '' : 'かも'}</i>)}</p>}
        {!grouped && me(x)}
        {on && (
          <div className="gi-b">
            <p role="status">{m && m.value !== GOODS_BAD.value ? '✅ 投稿しました（もう一度押すと取り消し）' : 'いま見た状況をタップ'}</p>
            <div className="gd-g">{ITEM_OPTIONS.map((o) => <button key={o.value} type="button" disabled={busy} aria-pressed={m?.value === o.value || (o.value === 'soldout' && asking === x.name)} onClick={() => press(x, o.value)}><u style={{ background: levelColor(o.level) }} />{o.label}</button>)}</div>
            {sizes && (
              <div className="gi-s"><p>売り切れていたのは？{x.opts.length > 0 && <small>（いくつでも）</small>}</p><div>
                {x.opts.map((o) => <button key={o} type="button" disabled={busy} aria-pressed={m?.value === 'soldout' && (m.size === 'all' || m.size.split(',').includes(o))} onClick={() => pickOpt(x, o)}>{o}</button>)}
                {GOODS_SIZES.filter((z) => !x.opts.length || z.value === 'all').map((z) => <button key={z.value} type="button" disabled={busy} aria-pressed={m?.value === 'soldout' && m.size === z.value} onClick={() => void send(x.name, 'soldout', z.value)}>{partLabel(z.value, x.sized)}</button>)}
              </div></div>
            )}
            {err && <p className="gd-err" role="alert">{err}</p>}
            {page}
          </div>
        )}
      </li>
    );
  };
  const hot = items.filter((x) => { const s = st.get(x.name); return s?.sold || (s?.avail && !s.avail.stale && s.avail.level > 0); })
    .sort((a, b) => { const t = (x: GoodsItem) => { const s = st.get(x.name)!; return s.sold?.first ?? s.avail!.at; }; return t(b) - t(a); });
  const soldMine = Object.entries(mine).filter(([k, m]) => m.value === 'soldout' && k.startsWith(`${shop}／`)).map(([k, m]) => { const n = k.slice(shop.length + 1); return n + (m.size ? `（${partLabel(m.size, items.find((x) => x.name === n)?.sized ?? '')}）` : ''); });
  return (
    <section className="gd gi" id="goods-items" aria-labelledby="gi-h">
      <div className="gd-h"><h2 id="gi-h"><span aria-hidden>👕</span>商品ごとの在庫</h2><span className="gd-n">{pickOnly && 'おもな'}{items.length}点</span></div>
      <p className="gi-q">{open ? '商品を押すと、「まだある・売り切れ」を投稿できます' : '当日、「まだある・売り切れ」が商品ごとに出ます'}</p>
      {link && <a className="gi-l" href={link} target="_blank" rel="noopener noreferrer">🔗 公式のグッズのページを見る ↗</a>}
      {open && shops.length > 1 && <div className="gi-t" role="group" aria-label="売り場">{shops.map((s) => <button key={s} type="button" aria-pressed={shop === s} onClick={() => { setShop(s); setAt(''); setAsking(''); }}>{s}</button>)}</div>}
      {open && grouped && hot.length > 0 && (
        <div className="gi-h"><h3>売り切れ・残りわずか</h3><ul>{(more ? hot : hot.slice(0, 5)).map((x) => <li key={x.name}><span>{x.name}</span>{pill(st.get(x.name))}{me(x)}</li>)}</ul>
          {hot.length > 5 && !more && <button type="button" className="gd-more" onClick={() => setMore(true)}>ほかの{hot.length - 5}点を見る ▾</button>}</div>
      )}
      {grouped ? groups.map((g, i) => {
        const n = g.items.filter((x) => st.get(x.name)?.sold).length;
        return <details key={g.cat} className="gi-g" open={i === 0 && g.items.length <= 12}><summary><b>{g.cat}</b><small>{g.items.length}点{n > 0 && <strong>・売り切れ {n}点</strong>}</small></summary><ul>{g.items.map(row)}</ul></details>;
      }) : <ul>{items.map(row)}</ul>}
      {gone && <p className="gi-gone" role="status">👎 が集まったため、「{gone}」の投稿を消しました。教えてくれてありがとうございます。</p>}
      {last && <GoodsShare eventId={eventId} r={last} s={share} items={soldMine} />}
      {posted && toilet && <ToiletAsk />}
      <p className="gd-f">商品名は{tip === 1 ? '来場者の投稿' : tip ? '公式の案内と来場者の投稿' : '公式の案内'}より{pickOnly && '（一部をのせています）'}。{open ? '在庫は来場者の投稿です。' : ''}</p>
    </section>
  );
}
