import { q } from '@/lib/db';
import { newYearMissing } from '@/lib/collect/sweep';
import { lookupNewYear } from './analytics/actions';
import PendingButton from '@/components/PendingButton';

/**
 * 🎍 まだ載っていない年末年始の名所（運営者の依頼 2026-12：初詣に向けてページを充実）。12/1〜1/10 だけ・無ければ出さない。
 * 「探して掲載」で公式サイトを AI の Web 検索で探し、自動収集へ（約5円・同じ名所は1回だけ）。掲載されるかは自動公開の決まりどおり。
 */
export default async function NewYearMissing() {
  const rows = await newYearMissing().catch(() => []);
  if (!rows.length) return null;
  const tried = new Map((await q<{ query: string; found: number }>("SELECT query, found FROM search_lookups WHERE query LIKE '初詣:%'").catch(() => []))
    .map((r) => [r.query, Number(r.found)]));
  return (
    <section className="panel small" style={{ margin: '8px 0 12px' }}>
      <strong>🎍 まだ載っていない初詣・年末年始の名所（{rows.length}か所）</strong>
      <p className="muted small" style={{ margin: '4px 0 6px' }}>
        参拝者の多い寺社などで、まだイベナウに無いものです。「探して掲載」を押すと、公式サイトを探して自動収集に回します（1回 約5円）。
        見つかれば、ふだんの自動収集で取り込み・地図づくり・公開まで進みます（数十分〜数時間）。毎年12/17以降の自動の探し直しでも探します。
      </p>
      <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
        {rows.map((r) => {
          const t = tried.get(`初詣:${r.pref}:${r.name}:${r.what ?? ""}`);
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
            </li>
          );
        })}
      </ul>
    </section>
  );
}
