'use client';
import Ico from '@/components/Ico';
import { useState, type Dispatch, type SetStateAction } from 'react';
import { useRouter } from 'next/navigation';
import { QUICK_ITEMS, badCount, GOODS_BAD, GOODS_SIZES, GOODS_SOLD, goodsGroups, goodsSold, itemSold, partLabel, type GoodsItem, type GoodsReport } from '@/lib/goods';
import { clockTime, relTime } from '@/lib/freshness';
import AskSlot, { tellAsked } from './AskSlot';
import GoodsShare, { type GoodsShareInfo } from './GoodsShare';
import PostedSheet, { PostedLine } from './PostedSheet';
import SoldWhat from './SoldWhat';
import { deletePost, markUndone } from './UndoPost';
import ToiletAsk from './ToiletAsk';

/**
 * グッズの売り切れ（運営者の判断 2026-12-29・v23.94「ふだんは列と『売り切れあり』だけ・押してはじめて商品の一覧を出して、どれかを報告」）。
 * 上：報告のあった商品だけ（🙋 私も確認・👎 誤った情報）。下：「売り切れあり」→ 商品を選ぶ（いくつでも・もう一度押すと取り消し）・無ければ名前を書く・どれか分からないときは「分からない」。
 * 商品名が無い公演は、押すとすぐ「売り切れあり」として送り、名前を書いてもらう。一覧を開いただけでは送らない。
 */
export default function GoodsSold({ eventId, shop, items, link, tip, pickOnly, list, setList, now, active, share, toilet, ask = false }: { /** 売り切れの投稿を「会場にいる方へ」の枠に出す（ライブのページ） */ ask?: boolean; eventId: number; shop: string; items: GoodsItem[]; link: string; /** 1＝来場者が書いた商品だけ・2＝公式の一覧に足した */ tip: number; pickOnly: boolean; list: GoodsReport[]; setList: Dispatch<SetStateAction<GoodsReport[]>>; now: number; /** ボタンを出す（売り場が複数のときは、開いている売り場だけ） */ active: boolean; share: GoodsShareInfo; toilet: boolean }) {
  const router = useRouter();
  const [opened, setOpened] = useState(ask && items.length > 0);
  const [asking, setAsking] = useState(''); // サイズ・種類を選ぶ前の商品
  const [mine, setMine] = useState<Record<string, { value: string; size: string }>>({}); // 自分の答え（商品ごと）
  const [any, setAny] = useState<GoodsReport | null>(null); // 商品を決めない「売り切れあり」の投稿（名前を書くときに要る）
  const [wrote, setWrote] = useState<string[]>([]); // 自分が書いた商品名（X・インスタ用）
  const [last, setLast] = useState<GoodsReport | null>(null);
  const [thanks, setThanks] = useState(false); // お礼の画面（列と同じ・運営者の依頼 2027-01-01）
  const [gone, setGone] = useState(''); // 「誤った情報」が集まって消えた商品
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  type R = { ok: boolean; error?: string; report?: GoodsReport; removed?: number; gone?: boolean };
  const post = async (body: object): Promise<R> => {
    setBusy(true); setErr('');
    const r = await fetch('/api/goods', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ eventId, shop, ...body }) })
      .then((x) => x.json() as Promise<R>).catch((): R => ({ ok: false, error: '電波が弱く、送れませんでした。もう一度押してください' }));
    setBusy(false);
    if (!r.ok) setErr(r.error ?? '送れませんでした');
    return r;
  };
  /** 商品を決めない「売り切れあり」（1人1日1回）。投稿の番号を返す */
  async function sendAny(): Promise<number | null> {
    if (any) return any.id;
    if (busy) return null;
    const r = await post({ value: GOODS_SOLD.value });
    if (!r.ok || !r.report) return null;
    const p = r.report;
    tellAsked('sold', true); setAny(p); setLast((l) => l ?? p); setThanks(true); setList((l) => [p, ...l.filter((x) => x.id !== p.id)]);
    return p.id;
  }
  /** value が空なら取り消し */
  async function send(item: string, value: string, size = '') {
    if (busy) return;
    const r = await post({ item, value, size });
    if (!r.ok) return;
    setAsking('');
    if (value === GOODS_SOLD.value) tellAsked('sold', true);
    if (r.gone) {
      setList((l) => l.filter((x) => !(x.shop === shop && x.item === item)));
      setMine((m) => { const n = { ...m }; delete n[item]; return n; });
      setGone(item); router.refresh();
      return;
    }
    const id = r.report?.id ?? r.removed;
    setList((l) => [...(r.report ? [r.report] : []), ...l.filter((x) => x.id !== id)]);
    setMine((m) => { const n = { ...m }; if (value) n[item] = { value, size }; else delete n[item]; return n; });
    if (value === GOODS_SOLD.value) { setLast(r.report ?? null); setThanks(!!r.report); } else if (last?.item === item) setLast(any);
  }
  /** お礼の画面の「取り消す」：いま投稿した「売り切れあり」と、選んだ・書いた商品を全部 */
  async function undo(): Promise<boolean> {
    for (const [item, m] of Object.entries(mine)) {
      if (m.value !== GOODS_SOLD.value) continue;
      const r = await post({ item, value: '' });
      if (!r.ok) return false;
      if (r.removed) markUndone('goods', r.removed);
      setList((l) => l.filter((x) => x.id !== r.removed));
      setMine((o) => { const n = { ...o }; delete n[item]; return n; });
    }
    if (any && !(await deletePost('goods', any.id))) return false;
    if (any) { markUndone('goods', any.id); setList((l) => l.filter((x) => x.id !== any.id)); }
    setAny(null); setWrote([]); setLast(null); setThanks(false); setOpened(ask && items.length > 0);
    return true;
  }
  const press = (x: GoodsItem) => {
    const m = mine[x.name];
    if (m?.value === GOODS_SOLD.value) return void send(x.name, '');
    if (x.sized) return setAsking(asking === x.name ? '' : x.name); // どれかを選んだときに送る
    void send(x.name, GOODS_SOLD.value);
  };
  /** サイズ・種類を1つずつ（もう一度押すと外す）。全部選んだら「all」にまとめる */
  const pickOpt = (x: GoodsItem, o: string) => {
    const m = mine[x.name], cur = m?.value !== GOODS_SOLD.value ? [] : m.size === 'all' ? x.opts : m.size.split(',');
    const next = x.opts.filter((v) => (v === o ? !cur.includes(v) : cur.includes(v)));
    void send(x.name, next.length ? GOODS_SOLD.value : '', next.length === x.opts.length ? 'all' : next.join(','));
  };

  const st = new Map(items.map((x) => [x.name, itemSold(list, shop, x)]));
  const pill = (name: string) => {
    const s = st.get(name);
    return s && <span className="gd-v"><b className={s.label.endsWith('かも') ? 'may' : 'out'}>{s.label.replace(/^一部(サイズ|の種類)/, '一部')}</b><small>{clockTime(s.first)}〜・{s.n}人</small></span>;
  };
  const sold = items.filter((x) => st.get(x.name)).sort((a, b) => st.get(b.name)!.first - st.get(a.name)!.first);
  /** 「私も確認しました」：同じ内容で1人分を足す。2人になると「かも」が外れる */
  const me = (x: GoodsItem) => {
    const s = st.get(x.name)!, m = mine[x.name], names = s.opts.map((o) => o.name);
    const size = !x.sized ? '' : names.length ? (names.length === x.opts.length ? 'all' : x.opts.filter((o) => names.includes(o)).join(',')) : /^全/.test(s.label) ? 'all' : 'some';
    const bad = badCount(list, shop, x.name), no = m?.value === GOODS_BAD.value;
    return (
      <div className="gi-mes">
        {m?.value === GOODS_SOLD.value ? <span className="gi-me on">✅ 投稿ずみ</span> : <button type="button" className="gi-me" disabled={busy} aria-label={`${x.name}：私も確認しました`} onClick={() => void send(x.name, GOODS_SOLD.value, size)}>🙋 私も確認</button>}
        <button type="button" className="gi-me bad" disabled={busy} aria-pressed={no} aria-label={`${x.name}：これは誤った情報です`} onClick={() => void send(x.name, no ? '' : GOODS_BAD.value)}>👎 誤った情報{bad > 0 && ` ${bad}`}</button>
      </div>
    );
  };
  const row = (x: GoodsItem) => {
    const m = mine[x.name], on = m?.value === GOODS_SOLD.value;
    return (
      <li key={x.name}>
        <button type="button" className="gi-r" disabled={busy} aria-pressed={on} aria-expanded={x.sized ? on || asking === x.name : undefined} onClick={() => press(x)}><i aria-hidden>{on ? '☑' : '☐'}</i><span className="gi-n">{x.name}</span>{pill(x.name)}</button>
        {x.sized && (on || asking === x.name) && (
          <div className="gi-s"><p>売り切れていたのは、どれですか？{x.opts.length > 0 && <small>（いくつでも）</small>}</p><div>
            {x.opts.map((o) => <button key={o} type="button" disabled={busy} aria-pressed={on && (m.size === 'all' || m.size.split(',').includes(o))} onClick={() => pickOpt(x, o)}>{o}</button>)}
            {GOODS_SIZES.filter((z) => !x.opts.length || z.value === 'all').map((z) => <button key={z.value} type="button" disabled={busy} aria-pressed={on && m.size === z.value} onClick={() => void send(x.name, GOODS_SOLD.value, z.value)}>{partLabel(z.value, x.sized)}</button>)}
          </div></div>
        )}
      </li>
    );
  };
  const groups = goodsGroups(items), plain = groups.length === 1 && !groups[0].cat, total = goodsSold(list, shop);
  const names = [...Object.entries(mine).filter(([, m]) => m.value === GOODS_SOLD.value).map(([n, m]) => n + (m.size ? `（${partLabel(m.size, items.find((x) => x.name === n)?.sized ?? '')}）` : '')), ...wrote.filter((w) => !mine[w])];
  /** 商品を選ぶ所（投稿のあとは、お礼の画面の中に出す） */
  const panel = (
    <div className="gi gi-p">
      {items.length > 0 && <>
        <p className="gi-q">{last ? 'ほかにもあれば、続けて押してください' : '売り切れていた商品を押してください'}<small>（いくつでも・もう一度押すと取り消し）</small></p>
        {plain ? <ul>{items.map(row)}</ul> : groups.map((g, i) => <details key={g.cat} className="gi-g" open={(i === 0 && g.items.length <= 12) || g.items.some((x) => mine[x.name])}><summary><b>{g.cat}</b><small>{g.items.length}点</small></summary><ul>{g.items.map(row)}</ul></details>)}
      </>}
      <SoldWhat quick={items.length && tip !== 1 ? [] : QUICK_ITEMS.filter((n) => !items.some((x) => x.name === n))} label={items.length ? '一覧に無い商品' : 'なんの商品でしたか？'} getId={sendAny} onSent={(t, rep) => { setWrote((l) => [...l, t]); if (rep) { setList((l) => [rep, ...l.filter((x) => x.id !== rep.id)]); setMine((m) => ({ ...m, [t]: { value: rep.value, size: '' } })); } router.refresh(); }} />
      {items.length > 0 && !last && <button type="button" className="gi-any" disabled={busy} onClick={() => void sendAny()}>どの商品か分からない</button>}
      {items.length > 0 && <p className="gd-f">商品名は{tip === 1 ? '来場者の投稿' : tip ? '公式の案内と来場者の投稿' : '公式の案内'}より{pickOnly && '（一部だけ）'}。{link && <a href={link} target="_blank" rel="noopener noreferrer">公式のグッズのページ ↗</a>}</p>}
    </div>
  );
  return (
    <>
      {sold.length > 0 && (
        <div className="gi-h"><h3><Ico n="soldout" /> 売り切れの報告</h3><ul>{(more ? sold : sold.slice(0, 5)).map((x) => {
          const s = st.get(x.name)!;
          return <li key={x.name}><span>{x.name}</span>{pill(x.name)}
            {s.opts.length > 0 && !/^全/.test(s.label) && <p className="gi-o">{s.opts.map((o) => <i key={o.name} className={o.n > 1 ? undefined : 'w'}>{o.name}{o.n > 1 ? '' : 'かも'}</i>)}</p>}{me(x)}</li>;
        })}</ul>
          {sold.length > 5 && !more && <button type="button" className="gd-more" onClick={() => setMore(true)}>ほかの{sold.length - 5}点を見る ▾</button>}</div>
      )}
      {gone && <p className="gi-gone" role="status">👎 が集まったため、「{gone}」の投稿を消しました。教えてくれてありがとうございます。</p>}
      {active && (
        <AskSlot to={ask ? 'sold' : undefined}><div className="gd-so">
          <div className="gd-sr" hidden={ask && items.length > 0}><p><b>グッズの売り切れ</b><small>{total ? <><strong>{total.n}人が投稿</strong>・{relTime(total.at, now)}{!sold.length && <><br />どの商品かは、まだ分かりません</>}</> : '見かけたら教えてください'}</small></p>
            <button type="button" disabled={busy} aria-expanded={opened} onClick={() => { if (last && !items.length) setThanks(true); else if (!opened && !items.length) void sendAny().then((id) => { if (id) setOpened(true); }); else setOpened(!opened); }}><span aria-hidden><Ico n="soldout" /></span>売り切れあり</button></div>
          {last && <PostedLine onOpen={() => setThanks(true)} />}
          {opened && !thanks && (items.length > 0 || !last) && panel}
          {err && <p className="gd-err" role="alert">{err}</p>}
        </div></AskSlot>
      )}
      {thanks && last && (
        <PostedSheet event={share.event} what="グッズ" r={last} label={names.length ? `${names.slice(0, 3).join('・')}${names.length > 3 ? 'など' : ''}の売り切れ` : '売り切れあり'} ask topic="sold" undo={undo} onUndone={() => {}} onClose={() => { setThanks(false); tellAsked('sold'); }}>
          {panel}
          {err && <p className="gd-err" role="alert">{err}</p>}
          <GoodsShare eventId={eventId} r={last} s={share} items={names} />
          {toilet && <ToiletAsk />}
        </PostedSheet>
      )}
    </>
  );
}
