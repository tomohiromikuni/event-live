import { requireAdmin } from '@/lib/admin';
import { addDays, todayJST } from '@/lib/dates';
import { liveList, md, wd } from '@/lib/liveList';
import { siteUrl } from '@/lib/site';
import { SC_HOME } from '../../IndexRequests';
import MHead from '../MHead';
import LiveCopy from './LiveCopy';

export const dynamic = 'force-dynamic';

/** 公開中のライブの一覧・日付順（運営者の依頼 2027-01-01） */
export default async function Lives({ searchParams }: { searchParams: Promise<{ m?: string; g?: string }> }) {
  await requireAdmin();
  const sp = await searchParams, todo = sp.g === 'yet', t = todayJST(), all = await liveList();
  const yet = all.filter((r) => !r.sent && !r.inGoogle), base = todo ? yet : all;
  const months = [...new Set(all.map((r) => r.day.slice(0, 7)))], m = months.includes(sp.m ?? '') ? sp.m! : '';
  const list = m ? base.filter((r) => r.day.startsWith(m)) : base;
  const to = (mm: string, y: boolean) => { const s = [mm && `m=${mm}`, y && 'g=yet'].filter(Boolean).join('&'); return `/admin/m/lives${s ? `?${s}` : ''}`; };
  const days = new Map<string, typeof list>();
  for (const r of list) days.set(r.day, [...(days.get(r.day) ?? []), r]);
  return (
    <div className="admin-m">
      <MHead back />
      <h1 className="am-h1">🎤 ライブ日程</h1>
      <p className="am-sub">公開中の大きな会場のライブ・公演・日付順（全{all.length}件）</p>
      <p className="lv-ms"><a href={to('', todo)} className={m ? '' : 'on'}>すべて</a>{months.map((x) => <a key={x} href={to(x, todo)} className={m === x ? 'on' : ''}>{Number(x.slice(5))}月<small>{base.filter((r) => r.day.startsWith(x)).length}</small></a>)}</p>
      <p className="am-want-k"><a href={to(m, false)} className={todo ? '' : 'on'}>全部</a><a href={to(m, true)} className={todo ? 'on' : ''}>Google にまだ {yet.length}件</a></p>
      {list.length === 0 && <p className="am-card">あてはまるライブはありません</p>}
      {[...days].map(([d, items]) => (
        <section key={d} className="am-card lv-day">
          <p className="lv-d">{md(d)}<small>（{wd(d)}）</small>{d === t && <i>今日</i>}{d === addDays(t, 1) && <i>明日</i>}<small>{items.length}件</small></p>
          {items.map((r) => (
            <div key={r.id} className="lv-r">
              <a href={`/events/${r.slug}`}>
                <b>{r.name}</b>
                <span>{r.hall}・{r.pref}</span>
                <span>{r.end > d ? `〜${md(r.end)}（${wd(r.end)}）・` : ''}{r.start ? `${r.start}開演` : <em>開演時刻は未確認</em>}{r.goods ? '・🛍️商品名あり' : ''}</span>
              </a>
              {r.inGoogle ? <span className="lv-g ok">✅ 登録済み</span> : <LiveCopy slug={r.slug} url={`${siteUrl()}/events/${r.slug}`} home={SC_HOME} done={r.sent} />}
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
