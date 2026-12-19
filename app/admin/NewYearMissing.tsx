import { q } from '@/lib/db';
import { newYearHidden, newYearMissing } from '@/lib/collect/sweep';
import { lookupNewYear } from './analytics/actions';
import PendingButton from '@/components/PendingButton';

/**
 * 🎍 まだ載っていない年末年始の名所・冬の大きな行事（運営者の依頼 2026-12：初詣に向けてページを充実）。12/1〜2/15 だけ・無ければ出さない。
 * 「探して掲載」で公式サイトを AI の Web 検索で探し、自動収集へ（約5円・同じ名所は1回だけ）。掲載されるかは自動公開の決まりどおり。
 */
export default async function NewYearMissing() {
  const rows = await newYearMissing().catch(() => []);
  const hidden = await newYearHidden().catch(() => []);
  if (!rows.length && !hidden.length) return null;
  const tried = new Map((await q<{ query: string; found: number }>("SELECT query, found FROM search_lookups WHERE query LIKE '初詣:%'").catch(() => []))
    .map((r) => [r.query, Number(r.found)]));
  // 定期実行が自動で探した回数（初詣自動:都道府県:名前:何を:回数）
  const auto = new Map<string, number>();
  for (const r of await q<{ query: string }>("SELECT query FROM search_lookups WHERE query LIKE '初詣自動:%'").catch(() => [])) {
    const k = r.query.replace(/^初詣自動:/, '').replace(/:\d+$/, '');
    auto.set(k, (auto.get(k) ?? 0) + 1);
  }
  return (
    <section className="panel small" style={{ margin: '8px 0 12px' }}>
      <strong>🎍 まだ載っていない初詣・冬の大きな行事（{rows.length + hidden.length}か所）</strong>
      <p className="muted small" style={{ margin: '4px 0 6px' }}>
        参拝者の多い寺社や、冬の大きな行事（雪まつり・一般参賀・有馬記念など）で、まだイベナウに無いものです。「探して掲載」を押すと、公式サイトを探して自動収集に回します（1回 約5円）。
        見つかれば、ふだんの自動収集で取り込み・地図づくり・公開まで進みます（数十分〜数時間）。押さなくても、定期実行が30分に1か所ずつ自動で探します（1か所3回まで・2日おき）。
        見つかった名所のイベントは自動で「特別（広く探す）」にして、駐車場・トイレが少なくても公開します。
      </p>
      <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
        {rows.map((r) => {
          const t = tried.get(`初詣:${r.pref}:${r.name}:${r.what ?? ""}`);
          const a = auto.get(`${r.pref}:${r.name}:${r.what ?? ''}`) ?? 0;
          return (
            <li key={`${r.pref}${r.name}${r.what ?? ''}`} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', padding: '4px 0', borderTop: '1px solid #eef0f3' }}>
              <span style={{ flex: '1 1 220px' }}><b>{r.name}</b> <span className="muted">（{r.pref}{r.what ? `・${r.what.replace(/（.*?）/g, '')}` : ''}）</span></span>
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
        })}
        {hidden.map((h) => (
          <li key={`h${h.eventId}`} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', padding: '4px 0', borderTop: '1px solid #eef0f3' }}>
            <span style={{ flex: '1 1 220px' }}><b>{h.name}</b> <span className="muted">（{h.pref}）</span> <a href={`/admin/events/${h.eventId}`}>{h.eventName}</a></span>
            <span style={{ color: '#b45309' }}>見つかったが非公開：{h.reason}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
