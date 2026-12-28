'use client';
import { useEffect, useState } from 'react';
import { GOODS_OPTIONS, peopleFor, GOODS_SIZES, GOODS_SOLD, partLabel, goodsGroups, goodsNow, goodsSold, goodsSoldItems, similarPast, type GoodsItem, type GoodsReport, type PastGoods } from '@/lib/goods';
import GoodsShare, { type GoodsShareInfo } from './GoodsShare';
import { levelColor, relTime } from '@/lib/freshness';

/**
 * グッズ売り場の列（案A・運営者の判断 2026-12-28）。ボタンは開催日だけ・それより前は1行だけ。地図には出さない。
 * 売り場が複数あると公式で分かったときは、名前ごとの行（押した行だけボタンが開く）。
 */
export default function GoodsCard({ eventId, shops, initial, serverNow, open, link, note, share, pickOnly, items, itemsLink, past }: { past: PastGoods | null; items: GoodsItem[]; itemsLink: string; pickOnly: boolean; note: string; share: GoodsShareInfo; eventId: number; shops: string[]; initial: GoodsReport[]; serverNow: number; open: boolean; link: string }) {
  const [list, setList] = useState(initial);
  const [now, setNow] = useState(serverNow);
  const [skew] = useState(() => (typeof window === 'undefined' ? 0 : serverNow - Date.now()));
  const [at, setAt] = useState(shops[0] ?? '');
  const [done, setDone] = useState<{ id: number; shop: string; value: string; people: number } | null>(null);
  const [picked, setPicked] = useState<Record<string, string>>({}); // 自分が選んだ、売り切れの商品 → サイズ（'some'・'all'・サイズ無しは ''）
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [moreSold, setMoreSold] = useState(false);
  const groups = goodsGroups(items);

  useEffect(() => {
    const on = (ev: Event) => {
      const d = (ev as CustomEvent<{ goods: GoodsReport[]; now: number }>).detail;
      // サーバーの短い控えにまだ無い、直前の自分の投稿は消さない
      setList((prev) => [...prev.filter((r) => !d.goods.some((x) => x.id === r.id) && d.now - r.created_at < 30_000), ...d.goods.map((x) => { const p = prev.find((r) => r.id === x.id); return p && p.people && !x.people ? { ...x, people: p.people } : x; })]);
      setNow(d.now);
    };
    addEventListener('evenow:goods', on);
    const t = setInterval(() => setNow(Date.now() + skew), 15_000);
    return () => { removeEventListener('evenow:goods', on); clearInterval(t); };
  }, [skew]);

  const send = async (body: object) => {
    const r = await fetch('/api/goods', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return (await r.json()) as { ok: boolean; error?: string; report?: GoodsReport; mine?: Record<string, string>; removed?: number };
  };
  async function tap(shop: string, value: string) {
    if (busy) return;
    setBusy(true); setErr('');
    try {
      const r = await send({ eventId, shop, value });
      if (r.ok && r.report) { setList((l) => [r.report!, ...l.filter((x) => x.id !== r.report!.id)]); setNow(Date.now() + skew); setDone({ id: r.report.id, shop, value, people: 0 }); setPicked(r.mine ?? {}); } else setErr(r.error ?? '投稿できませんでした');
    } catch { setErr('電波が弱く、送れませんでした。もう一度押してください'); }
    setBusy(false);
  }
  async function people(n: number) {
    if (!done || busy) return;
    setBusy(true); setErr('');
    try {
      const r = await send({ id: done.id, people: n });
      if (r.ok) { setDone({ ...done, people: n }); setList((l) => l.map((x) => (x.id === done.id ? { ...x, people: n } : x))); } else setErr('人数を送れませんでした（投稿はできています）');
    } catch { setErr('電波が弱く、人数を送れませんでした（投稿はできています）'); }
    setBusy(false);
  }

  /** サイズ・種類を1つずつ選ぶ（もう一度押すと外す）。全部選んだら「all」にまとめる */
  const pickOpt = (x: GoodsItem, o: string) => {
    const cur = picked[x.name] === 'all' ? x.opts : (picked[x.name] ?? '').split(',').filter((v) => x.opts.includes(v));
    const next = x.opts.filter((v) => (v === o ? !cur.includes(v) : cur.includes(v)));
    void pick(x.name, next.length === x.opts.length ? 'all' : next.join(','), next.length > 0);
  };
  async function pick(item: string, size = '', on = picked[item] !== size) {
    if (!done || busy) return;
    setBusy(true); setErr('');
    try {
      const r = await send({ id: done.id, item, size, on });
      if (r.ok) { setPicked((l) => { const m = { ...l }; if (on) m[item] = size; else delete m[item]; return m; }); setNow(Date.now() + skew); setList((l) => (on && r.report ? [r.report, ...l.filter((x) => x.id !== r.report!.id)] : l.filter((x) => x.id !== r.removed))); } else setErr('送れませんでした。ページを読み直してください');
    } catch { setErr('電波が弱く、送れませんでした。もう一度押してください'); }
    setBusy(false);
  }

  /** 前回の売り切れ：似た商品があればその商品の下に、無いものは「前回は○○が○時ごろ」とまとめて（運営者の依頼 2026-12-28） */
  const when = past ? `${Number(past.date.slice(0, 4)) !== new Date(serverNow).getFullYear() ? `${past.date.slice(0, 4)}/` : ''}${Number(past.date.slice(5, 7))}/${Number(past.date.slice(8))}` : '';
  const matched = new Set(items.map((x) => similarPast(x.name, past)?.item).filter(Boolean));
  const rest = past?.items.filter((x) => !matched.has(x.item)) ?? [];
  const catalog = items.length > 0 && (
    <details className="gd-cat"><summary><b>{pickOnly ? 'おもなグッズ' : 'グッズ一覧'}</b><small>{items.length}点</small></summary>
      {groups.map((g) => <div key={g.cat}>{g.cat && <h3>{g.cat}</h3>}<ul>{g.items.map((x) => {
        const p = similarPast(x.name, past);
        return <li key={x.name}><span>{x.name}</span>{x.opts.length > 0 && <small>{x.opts.join('・')}</small>}{p && <em>前回{p.item === x.name ? '' : `、似た商品（${p.item}）`}は {p.at}ごろ {p.label}の投稿</em>}</li>;
      })}</ul></div>)}
      <small>商品名は{itemsLink ? <a href={itemsLink} target="_blank" rel="noopener noreferrer">公式の案内 ↗</a> : '公式の案内'}より{pickOnly && '（一部をのせています）'}</small></details>
  );
  const before = past && (
    <details className="gd-past" open={!open}><summary><b>前回の売り切れ</b><small>{when}{past.same ? '（この公演の前の日）' : past.venue && ` ${past.venue}`}</small></summary>
      {matched.size > 0 && <ul>{items.map((x) => ({ x, p: similarPast(x.name, past) })).filter((y) => y.p).sort((a, b) => a.p!.at.padStart(5, '0').localeCompare(b.p!.at.padStart(5, '0'))).slice(0, 6).map(({ x, p }) =>
        <li key={x.name}><span>{x.name}{p!.item !== x.name && <small>前回の似た商品：{p!.item}</small>}</span><b>{p!.at}ごろ</b><small>{p!.label}・{p!.n}人</small></li>)}</ul>}
      {rest.length > 0 && (matched.size > 0 ? <p>前回は、ほかに{rest.slice(0, 5).map((x) => `${x.item}（${x.at}ごろ）`).join('、')}の売り切れの投稿がありました。</p>
        : <ul>{rest.slice(0, 6).map((x) => <li key={x.item}><span>{x.item}</span><b>{x.at}ごろ</b><small>{x.label}・{x.n}人</small></li>)}</ul>)}
      {past.long && <p>グッズ売り場は {past.long}に「長い列」の投稿がありました。</p>}
      <small>前回の来場者の投稿です。今回とは品ぞろえ・数がちがうことがあります。</small></details>
  );

  if (!open) return (
    <section className="gd" aria-label="グッズ売り場の列"><p className="gd-pre in"><b><span aria-hidden>🛍️</span> グッズ売り場の列</b><span>{note ? `🕒 ${note}・` : ''}当日、列と売り切れの様子がここに出ます</span></p>{before}{catalog}</section>
  );

  const state = (shop: string) => {
    const c = goodsNow(list, shop, now, share.scale);
    if (!c) return <span className="gd-n">まだ投稿なし</span>;
    return <span className="gd-v">{c.stale ? <b className="old">⚠️ {c.report.label}</b> : <b style={{ background: levelColor(c.report.level) }}>{c.report.label}</b>}
      <small>{c.people && <strong>{c.people}</strong>}{c.people && '・'}{relTime(c.report.created_at, now)}</small></span>;
  };
  const buttons = (shop: string) => {
    const mine = done?.shop === shop ? done : null;
    return (
      <div className="gd-in">
        <p className="gd-q" role="status">{mine ? '✅ 投稿しました。ありがとうございます！' : 'いま見た状況をタップ'}</p>
        <div className="gd-g">
          {GOODS_OPTIONS.map((o) => <button key={o.value} type="button" disabled={busy} aria-pressed={mine?.value === o.value} onClick={() => void tap(shop, o.value)}><u style={{ background: levelColor(o.level) }} />{o.label}</button>)}
        </div>
        {mine?.value === 'long' && (
          <div className="gd-p"><p>だいたい何人くらい？<small>（任意）</small></p>
            <div>{peopleFor('', share.scale).map((x) => <button key={x.value} type="button" disabled={busy} aria-pressed={mine.people === x.value} onClick={() => void people(x.value)}>{x.ask}</button>)}</div></div>
        )}
        {(() => {
          const sold = goodsSold(list, shop), out = goodsSoldItems(list, shop, items), choosing = items.length > 0 && mine?.value === GOODS_SOLD.value;
          return (
            <div className="gd-so">
              <div className="gd-sr"><p><b>グッズの売り切れ</b><small>{sold ? <><strong>{sold.n}人が投稿</strong>・{relTime(sold.at, now)}</> : '見かけたら教えてください'}</small></p>
                <button type="button" disabled={busy} aria-pressed={mine?.value === GOODS_SOLD.value} onClick={() => void tap(shop, GOODS_SOLD.value)}><span aria-hidden>🏷️</span>売り切れあり</button></div>
              {choosing && (
                <div className="gd-it"><p>何が売り切れていましたか？<small>（いくつでも・もう一度押すと取り消し）</small></p>
                  {groups.map((g) => {
                    const body = <>
                      {g.items.filter((x) => x.sized).map((x) => x.opts.length ? (
                        <div key={x.name} className="gd-op" role="group" aria-label={x.name}><b>{x.name}</b><div>
                          {x.opts.map((o) => <button key={o} type="button" disabled={busy} aria-pressed={picked[x.name] === 'all' || (picked[x.name] ?? '').split(',').includes(o)} onClick={() => pickOpt(x, o)}>{o}</button>)}
                          <button type="button" className="all" disabled={busy} aria-pressed={picked[x.name] === 'all'} onClick={() => void pick(x.name, 'all')}>{partLabel('all', x.sized)}</button></div></div>
                      ) : <div key={x.name} className="gd-sz" role="group" aria-label={x.name}><b>{x.name}</b>{GOODS_SIZES.map((z) => <button key={z.value} type="button" disabled={busy} aria-pressed={picked[x.name] === z.value} onClick={() => void pick(x.name, z.value)}>{partLabel(z.value, x.sized)}</button>)}</div>)}
                      <div>{g.items.filter((x) => !x.sized).map((x) => <button key={x.name} type="button" disabled={busy} aria-pressed={x.name in picked} onClick={() => void pick(x.name)}>{x.name}</button>)}</div></>;
                    const c = g.items.filter((x) => x.name in picked).length;
                    return g.cat ? <details key={g.cat} className="gd-gr"><summary><b>{g.cat}</b><small>{c ? <strong>{c}点を選択中</strong> : `${g.items.length}点`}</small></summary>{body}</details> : <div key="all" className="gd-flat">{body}</div>;
                  })}
                  <small>商品名は{itemsLink ? <a href={itemsLink} target="_blank" rel="noopener noreferrer">公式の案内 ↗</a> : '公式の案内'}より{pickOnly && '（一部をのせています）'}</small></div>
              )}
              {out.length > 0 && <ul aria-label="売り切れの投稿がある商品">{(moreSold ? out : out.slice(0, 5)).map((x) => <li key={x.item}><span>{x.item}</span><b className={x.label.endsWith('かも') ? 'w' : undefined}>{x.label}</b><small>{x.n}人・{relTime(x.at, now)}</small>
                {x.opts.length > 0 && !/^全/.test(x.label) && <p>{x.opts.map((o) => <i key={o.name} className={o.n > 1 ? undefined : 'w'}>{o.name}{o.n > 1 ? '' : 'かも'}</i>)}</p>}</li>)}</ul>}
              {out.length > 5 && !moreSold && <button type="button" className="gd-more" onClick={() => setMoreSold(true)}>ほかの{out.length - 5}点を見る ▾</button>}
            </div>
          );
        })()}
        {mine && list.some((r) => r.id === mine.id) && <GoodsShare eventId={eventId} r={list.find((r) => r.id === mine.id)!} s={share} items={mine.value === GOODS_SOLD.value ? Object.entries(picked).map(([k, z]) => k + (z ? `（${partLabel(z, items.find((x) => x.name === k)?.sized ?? '')}）` : '')) : []} />}
        {err && at === shop && <p className="gd-err" role="alert">{err}</p>}
      </div>
    );
  };
  return (
    <section className="gd" aria-labelledby="gd-h">
      <div className="gd-h"><h2 id="gd-h"><span aria-hidden>🛍️</span>グッズ売り場の列</h2>{shops.length > 1 ? <span className="gd-n">{shops.length}か所</span> : state(shops[0] ?? '')}</div>
      {(shops.length === 1 || note) && <p className="gd-one">{shops.length === 1 && <span>📍 {shops[0]}</span>}{note && <span>🕒 {note}</span>}</p>}
      {shops.length > 1 ? shops.map((s) => (
        <div key={s} className="gd-s">
          <button type="button" className="gd-l" aria-expanded={at === s} onClick={() => { setAt(at === s ? '' : s); setErr(''); }}><span>{s}</span>{state(s)}<em aria-hidden>{at === s ? '▴' : '▾'}</em></button>
          {at === s && buttons(s)}
        </div>
      )) : buttons(shops[0] ?? '')}
      {before}{catalog}
      <p className="gd-f">{shops.length || note ? '場所・時間は変わることがあります。' : '売り場の場所・販売時間は '}{link ? <a href={link} target="_blank" rel="noopener noreferrer">{shops.length || note ? '公式の案内 ↗' : '公式サイトで ↗'}</a> : '公式の案内でご確認ください'}</p>
    </section>
  );
}
