import { after, NextResponse } from 'next/server';
import { liveAlert } from '@/lib/sns/notify';
import { postTip } from '@/lib/goodsTips';
import { postEnd, postStep, postGoods, postGoodsItem, setGoodsPeople, undoGoods } from '@/lib/goodsStore';

/** グッズ売り場の列：{ eventId, shop, value } で投稿、（trend が same＝いまも長い列・up＝さらに伸びた・down＝少し減った。up に選んだ人数・分からないなら 0）、{ id, people } で「長い列」のだいたいの人数を足す、{ eventId, shop, item, value, size } で商品の売り切れ・誤った情報（value が空なら取り消し） */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const clear = (id?: number) => { if (id) (globalThis as { __liveCache?: Map<number, unknown> }).__liveCache?.delete(id); }; // 次の自動更新ですぐ出るように
  // 「売り切れあり」を押した人が書いた商品名（自動で確かめて、通ればすぐ一覧にのる）
  if (b && Number.isInteger(b.id) && typeof b.tip === 'string') {
    const r = await postTip(b.id as number, b.tip.slice(0, 200));
    clear(r.event_id);
    if (r.ok && r.event_id) after(() => liveAlert(r.event_id!)); // 商品名が分かったら、X の文にも
    return NextResponse.json(r, { status: r.ok ? 201 : 400 });
  }
  if (b && Number.isInteger(b.id) && typeof b.people === 'number') {
    const r = await setGoodsPeople(b.id as number, b.people);
    clear(r.event_id);
    if (r.ok && r.event_id) after(() => liveAlert(r.event_id!)); // 人数が分かったら、下書きの文にも入れる
    return NextResponse.json({ ok: r.ok, size: r.size }, { status: r.ok ? 200 : 400 });
  }
  if (b && Number.isInteger(b.eventId) && typeof b.item === 'string' && typeof b.shop === 'string' && typeof b.value === 'string') {
    const r = await postGoodsItem(b.eventId as number, b.shop, b.item, b.value, typeof b.size === 'string' ? b.size : '');
    if (r.ok) { clear(b.eventId as number); after(() => liveAlert(b.eventId as number, b.value !== 'soldout')); }
    return NextResponse.json(r, { status: r.ok ? 201 : 429 });
  }
  // 終わった時刻（ended＝何分前）
  if (b && Number.isInteger(b.eventId) && typeof b.ended === 'number') {
    const r = await postEnd(b.eventId as number, b.ended);
    if (r.ok) clear(b.eventId as number);
    return NextResponse.json(r, { status: r.ok ? 201 : 429 });
  }
  // 入場が始まった・開演の遅れ（lib/liveSteps.ts）
  if (b && Number.isInteger(b.eventId) && typeof b.step === 'string' && typeof b.n === 'number') {
    const r = await postStep(b.eventId as number, b.step, b.n);
    if (r.ok) clear(b.eventId as number);
    return NextResponse.json(r, { status: r.ok ? 201 : 429 });
  }
  if (!b || !Number.isInteger(b.eventId) || typeof b.shop !== 'string' || typeof b.value !== 'string') return NextResponse.json({ ok: false, error: '投稿できませんでした' }, { status: 400 });
  const r = await postGoods(b.eventId as number, b.shop, b.value, typeof b.trend === 'string' ? b.trend : '', Number.isInteger(b.up) ? (b.up as number) : undefined);
  if (r.ok) clear(b.eventId as number);
  if (r.ok && (b.value === 'long' || b.value === 'soldout' || b.value === 'lk_full')) after(() => liveAlert(b.eventId as number));
  return NextResponse.json(r, { status: r.ok ? 201 : 429 });
}

/** お礼の画面の「取り消す」（自分の投稿だけ） */
export async function DELETE(req: Request) {
  const b = (await req.json().catch(() => null)) as { id?: unknown } | null;
  const ev = typeof b?.id === 'number' ? await undoGoods(b.id) : null;
  if (ev) (globalThis as { __liveCache?: Map<number, unknown> }).__liveCache?.delete(ev);
  if (ev) after(() => liveAlert(ev, true));
  return NextResponse.json({ ok: !!ev }, { status: ev ? 200 : 400 });
}
