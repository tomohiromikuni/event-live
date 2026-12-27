import { requireAdmin } from '@/lib/admin';
import { FLOORS, floorLabel } from '@/lib/venueFloor';
import { FLOOR_ORIGINALS } from '@/lib/floorOriginals';
import MHead from '../MHead';
import FloorCompare from './FloorCompare';

export const dynamic = 'force-dynamic';

/** 館内図の見くらべ：イベナウの図と、会場の公式の図を並べて確かめる（運営者の依頼 2026-12-27・スマホの管理ページ） */
export default async function MobileFloors({ searchParams }: { searchParams: Promise<{ k?: string }> }) {
  await requireAdmin();
  const { k } = await searchParams;
  const i = FLOORS.findIndex((f) => f.key === k), floor = FLOORS[i];
  const name = (f: (typeof FLOORS)[number]) => f.title ?? f.venue;
  if (!floor) return (
    <div className="admin-m">
      <MHead back />
      <h1 className="am-h1">🗺️ 館内図の見くらべ</h1>
      <p className="am-sub">会場を選ぶと、イベナウの図と元の図（公式サイト）が並びます。</p>
      <section className="am-card fc-list">
        {FLOORS.map((f) => (
          <a key={f.key} href={`/admin/m/floors?k=${f.key}`} className="am-row am-tap">
            <span className="am-label">{name(f)}<small>{f.levels.map((n) => floorLabel(n, true)).join('・')}</small></span><b>{f.toilets.length}<small>か所</small> ›</b>
          </a>
        ))}
      </section>
      <p className="am-foot">元の図は会場のものです。イベナウには保存せず、この画面を開いたときだけ公式サイトから出しています。</p>
    </div>
  );
  const prev = FLOORS[i - 1], next = FLOORS[i + 1];
  return (
    <div className="admin-m fc-page">
      <MHead back="/admin/m/floors" />
      <h1 className="am-h1">{name(floor)}<small className="fc-n">{i + 1}／{FLOORS.length}</small></h1>
      <FloorCompare key={floor.key} floor={floor} originals={FLOOR_ORIGINALS[floor.key] ?? []} />
      <nav className="fc-nav">
        {prev ? <a href={`/admin/m/floors?k=${prev.key}`}>‹ {name(prev)}</a> : <span />}
        {next ? <a href={`/admin/m/floors?k=${next.key}`}>{name(next)} ›</a> : <span />}
      </nav>
    </div>
  );
}
