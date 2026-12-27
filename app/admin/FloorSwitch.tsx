import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/admin';
import { q } from '@/lib/db';
import { FLOORS, floorsOff, setVenueFloor } from '@/lib/venueFloor';

async function flip(f: FormData) {
  'use server';
  await requireAdmin();
  await setVenueFloor(q, String(f.get('key')), f.get('show') === '1');
  revalidatePath('/', 'layout');
}

/** 会場の館内図をすぐ消す・もどすボタン（運営者の依頼 2026-12-26・スマホとパソコンの管理ホームで共用） */
export default async function FloorSwitch({ mobile }: { mobile?: boolean }) {
  const off = await floorsOff(q);
  return (
    <section className={mobile ? 'am-card' : 'panel'}>
      {mobile ? <p className="am-label" style={{ margin: 0 }}>🗺️ 会場の館内図</p> : <h2>🗺️ 会場の館内図</h2>}
      <p className={mobile ? 'am-sub' : 'muted small'} style={mobile ? undefined : { marginTop: 0 }}>会場から止めてほしいと言われたら「すぐ消す」。イベントのページと投稿の記録は残ります。</p>
      <a href="/admin/m/floors" className={mobile ? 'am-btn am-btn-pink fc-open' : 'btn'}>🔍 元の図と見くらべる</a>
      {FLOORS.map((fl) => {
        const hidden = off.has(fl.key);
        return (
          <form key={fl.key} action={flip} className="fl-sw">
            <input type="hidden" name="key" value={fl.key} /><input type="hidden" name="show" value={hidden ? '1' : '0'} />
            <span><b>{(fl.title ?? fl.venue)}</b><small>{hidden ? '⚪ 消しています' : '🟢 掲載中'}</small></span>
            <button className={hidden ? 'fl-sw-on' : 'fl-sw-off'}>{hidden ? 'もう一度のせる' : 'すぐ消す'}</button>
          </form>
        );
      })}
    </section>
  );
}
