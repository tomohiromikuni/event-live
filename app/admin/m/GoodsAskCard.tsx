import { revalidatePath } from 'next/cache';
import { q } from '@/lib/db';
import { requireAdmin } from '@/lib/admin';
import { todayJST } from '@/lib/dates';
import { goodsToAsk, type GoodsAsk } from '@/lib/goodsAsk';

async function dismiss(f: FormData) {
  'use server';
  await requireAdmin();
  await q('UPDATE events SET goods_ask_off = 1 WHERE id = $1', [Number(f.get('id'))]);
  revalidatePath('/admin/m');
}
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8))}`;

/** 「🛍️ グッズを確認してください」：自動で商品名を取れなかった公演（lib/goodsAsk.ts） */
export default async function GoodsAskCard() {
  const list = await goodsToAsk().catch(() => [] as GoodsAsk[]);
  if (!list.length) return null;
  const today = Date.parse(todayJST());
  const row = (e: GoodsAsk) => {
    const left = Math.round((Date.parse(e.start_date) - today) / 86400e3), page = e.goods_find_url || e.goods_src;
    return (
      <div key={e.id} className="am-ask">
        <div className="am-ask-h"><b>{e.name}</b><form action={dismiss}><input type="hidden" name="id" value={e.id} /><button className="am-xmini am-mini-ghost" aria-label={`${e.name}をもう出さない`}>×</button></form></div>
        <p className="am-sub"><strong className={left <= 1 ? 'soon' : ''}>{left < 0 ? '開催中' : left === 0 ? '今日' : left === 1 ? '明日' : `あと${left}日`}</strong>・{md(e.start_date)}{e.end_date !== e.start_date && `〜${md(e.end_date)}`}・{e.goods_find_n ? `自動で${e.goods_find_n}回探して取れず` : 'まだ取れていません'}</p>
        <div className="am-ask-b">
          <a href={page || `https://www.google.com/search?q=${encodeURIComponent(`${e.name} グッズ 公式`)}`} target="_blank" rel="noopener noreferrer">{page ? '公式ページ ↗' : 'Google で探す ↗'}</a>
          <a href={`/admin/m/pc?to=/admin/events/${e.id}`}>商品名を入れる ›</a>
        </div>
      </div>
    );
  };
  return (
    <section className="am-card">
      <div className="am-xhead"><span className="am-label">🛍️ グッズを確認してください</span><span className="am-xcount">{list.length}件</span></div>
      <p className="am-sub">商品名を自動で取れなかった公演です。公式のグッズ一覧の画面を Claude に送るか、自分で入れてください。グッズが無いものは × で消せます。</p>
      {list.slice(0, 4).map(row)}
      {list.length > 4 && <details className="am-ask-more"><summary>ほか{list.length - 4}件 ▼</summary>{list.slice(4).map(row)}</details>}
    </section>
  );
}
