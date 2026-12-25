import { q } from '@/lib/db';
import { mustAutoKey, mustKey, newYearHidden, newYearMissing } from '@/lib/collect/sweep';
import { ROSTER } from '@/lib/collect/roster';
import { lookupNewYear } from './analytics/actions';
import { addDays } from '@/lib/dates';
import PendingButton from '@/components/PendingButton';

const SHOW = 8; // 最初に出す件数（残りは折りたたみ）

/**
 * 🏆 まだ載っていない名所・全国の有名なイベント（運営者の依頼 2026-12）。無ければ出さない。
 * 初詣・冬の行事は 12/1〜2/15、季節を問わない有名なイベント（鈴鹿のF1・花火大会・祭りなど＝lib/collect/roster.ts）は例年の時期の90日前から。
 * 「探して掲載」で公式サイトを AI の Web 検索で探し、自動収集へ（約5円・同じものは1回だけ）。掲載されるかは自動公開の決まりどおり。
 */
export default async function NewYearMissing() {
  const rows = await newYearMissing().catch(() => []);
  const hidden = await newYearHidden().catch(() => []);
  if (!rows.length && !hidden.length) return null;
  const tried = new Map((await q<{ query: string; found: number }>("SELECT query, found FROM search_lookups WHERE query LIKE '初詣:%' OR query LIKE '名簿:%'").catch(() => []))
    .map((r) => [r.query, Number(r.found)]));
  // 定期実行が自動で探した回数（mustAutoKey＋「:回数」）
  const auto = new Map<string, number>();
  for (const r of await q<{ query: string }>("SELECT query FROM search_lookups WHERE query LIKE '初詣自動:%' OR query LIKE '名簿自動:%'").catch(() => [])) {
    const k = r.query.replace(/:\d+$/, '');
    auto.set(k, (auto.get(k) ?? 0) + 1);
  }
  const line = (r: (typeof rows)[number]) => {
    const t = tried.get(mustKey(r));
    const a = auto.get(mustAutoKey(r)) ?? 0;
    return (
      <li key={`${r.pref}${r.name}${r.what ?? ''}`} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', padding: '4px 0', borderTop: '1px solid #eef0f3' }}>
        <span style={{ flex: '1 1 220px' }}><b>{r.name}</b> <span className="muted">（{r.pref}{r.roster ? `・例年 ${Number(addDays(r.from, 20).slice(5, 7))}月ごろ` : r.what ? `・${r.what.replace(/（.*?）/g, '')}` : ''}）</span></span>
        {t === undefined ? (
          <form action={lookupNewYear}>
            <input type="hidden" name="pref" value={r.pref} /><input type="hidden" name="name" value={r.name} /><input type="hidden" name="what" value={r.what ?? ''} />
            <PendingButton pending="探しています…">探して掲載</PendingButton>
          </form>
        ) : t > 0 ? <span style={{ color: '#15803d', fontWeight: 700 }}>✓ 公式ページ {t}件を自動収集へ（取り込み待ち）</span>
          : <span className="muted">探しましたが、公式ページが見つかりませんでした</span>}
        {a > 0 && <span className="muted">（自動で{a}回探した）</span>}
      </li>
    );
  };
  return (
    <section className="panel small" style={{ margin: '8px 0 12px' }}>
      <strong>🏆 まだ載っていない名所・全国の有名なイベント（{rows.length + hidden.length}件）</strong>
      <p className="muted small" style={{ margin: '4px 0 6px' }}>
        初詣の名所・冬の大きな行事と、全国で有名なイベント（鈴鹿のF1・花火大会・祭り・マラソンなど約{Math.floor(ROSTER.length / 10) * 10}件の名簿・例年の時期の90日前から）で、まだイベナウに無いものです。
        押さなくても、定期実行が30分に1つずつ自動で公式サイトを探します（1回 約5円）。急ぐものは「探して掲載」を押してください。
        今年の案内がまだ出ていないものは、間をあけて探し直します。見つかったものは自動で「特別（広く探す）」になります。
      </p>
      <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
        {rows.slice(0, SHOW).map(line)}
        {hidden.map((h) => (
          <li key={`h${h.eventId}`} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', padding: '4px 0', borderTop: '1px solid #eef0f3' }}>
            <span style={{ flex: '1 1 220px' }}><b>{h.name}</b> <span className="muted">（{h.pref}）</span> <a href={`/admin/events/${h.eventId}`}>{h.eventName}</a></span>
            <span style={{ color: '#b45309' }}>見つかったが非公開：{h.reason}</span>
          </li>
        ))}
      </ul>
      {rows.length > SHOW && (
        <details>
          <summary style={{ cursor: 'pointer', padding: '6px 0' }}>ほかの{rows.length - SHOW}件を見る</summary>
          <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>{rows.slice(SHOW).map(line)}</ul>
        </details>
      )}
    </section>
  );
}
