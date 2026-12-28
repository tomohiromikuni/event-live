import { NextResponse } from 'next/server';
import { postGoods, setGoodsItem, setGoodsPeople } from '@/lib/goodsStore';

/** グッズ売り場の列：{ eventId, shop, value } で投稿、{ id, people } で「長い列」のだいたいの人数を足す、{ id, item, size, on } で売り切れの商品を選ぶ・取り消す */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const clear = (id?: number) => { if (id) (globalThis as { __liveCache?: Map<number, unknown> }).__liveCache?.delete(id); }; // 次の自動更新ですぐ出るように
  if (b && Number.isInteger(b.id) && typeof b.people === 'number') {
    const r = await setGoodsPeople(b.id as number, b.people);
    clear(r.event_id);
    return NextResponse.json({ ok: r.ok }, { status: r.ok ? 200 : 400 });
  }
  if (b && Number.isInteger(b.id) && typeof b.item === 'string') {
    const r = await setGoodsItem(b.id as number, b.item, typeof b.size === 'string' ? b.size : '', b.on !== false);
    clear(r.event_id);
    return NextResponse.json(r, { status: r.ok ? 200 : 400 });
  }
  if (!b || !Number.isInteger(b.eventId) || typeof b.shop !== 'string' || typeof b.value !== 'string') return NextResponse.json({ ok: false, error: '投稿できませんでした' }, { status: 400 });
  const r = await postGoods(b.eventId as number, b.shop, b.value);
  if (r.ok) clear(b.eventId as number);
  return NextResponse.json(r, { status: r.ok ? 201 : 429 });
}
