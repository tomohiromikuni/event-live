import { NextResponse } from 'next/server';
import { postGoods, postGoodsItem, setGoodsPeople } from '@/lib/goodsStore';

/** グッズ売り場の列：{ eventId, shop, value } で投稿、{ id, people } で「長い列」のだいたいの人数を足す、{ eventId, shop, item, value, size } で商品ごとの在庫（value が空なら取り消し） */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const clear = (id?: number) => { if (id) (globalThis as { __liveCache?: Map<number, unknown> }).__liveCache?.delete(id); }; // 次の自動更新ですぐ出るように
  if (b && Number.isInteger(b.id) && typeof b.people === 'number') {
    const r = await setGoodsPeople(b.id as number, b.people);
    clear(r.event_id);
    return NextResponse.json({ ok: r.ok }, { status: r.ok ? 200 : 400 });
  }
  if (b && Number.isInteger(b.eventId) && typeof b.item === 'string' && typeof b.shop === 'string' && typeof b.value === 'string') {
    const r = await postGoodsItem(b.eventId as number, b.shop, b.item, b.value, typeof b.size === 'string' ? b.size : '');
    if (r.ok) clear(b.eventId as number);
    return NextResponse.json(r, { status: r.ok ? 201 : 429 });
  }
  if (!b || !Number.isInteger(b.eventId) || typeof b.shop !== 'string' || typeof b.value !== 'string') return NextResponse.json({ ok: false, error: '投稿できませんでした' }, { status: 400 });
  const r = await postGoods(b.eventId as number, b.shop, b.value);
  if (r.ok) clear(b.eventId as number);
  return NextResponse.json(r, { status: r.ok ? 201 : 429 });
}
