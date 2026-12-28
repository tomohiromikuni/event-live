import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/admin';
import { approveTip, dropTip, openTips, type Tip } from '@/lib/goodsTips';

async function approve(f: FormData) {
  'use server';
  await requireAdmin();
  await approveTip(Number(f.get('id')), String(f.get('text') ?? ''));
  revalidatePath('/admin/m');
}
// 「×」は別の処理にする（1つにまとめてボタンの値で分けると、値が届かず「のせる」になった）
async function drop(f: FormData) {
  'use server';
  await requireAdmin();
  await dropTip(Number(f.get('id')));
  revalidatePath('/admin/m');
}
const hm = (t: number) => new Date(t + 9 * 3600_000).toISOString().slice(5, 16).replace('-', '/').replace('T', ' ');

/** 「売り切れあり」を押した来場者が書いた商品名（lib/goodsTips.ts）。「のせる」を押すまで公開しない */
export default async function GoodsTipCard() {
  const list = await openTips().catch(() => [] as Tip[]);
  if (!list.length) return null;
  return (
    <section className="am-card">
      <div className="am-xhead"><span className="am-label">🏷️ 売り切れの商品名が届いています</span><span className="am-xcount">{list.length}件</span></div>
      <p className="am-sub">「のせる」を押すと、イベントのページの商品の一覧に出ます。名前は直せます（一覧と同じ名前にすると、同じ商品として数えます）。</p>
      {list.map((t) => (
        <form key={t.id} action={approve} className="am-tip">
          <p className="am-sub"><b>{t.name}</b><br />{hm(t.created_at)}{t.shop && `・${t.shop}`}</p>
          <input type="hidden" name="id" value={t.id} />
          <div><input name="text" defaultValue={t.text} maxLength={48} aria-label="商品の名前" /><button>のせる</button><button formAction={drop} className="x" aria-label="のせない">×</button></div>
        </form>
      ))}
    </section>
  );
}
