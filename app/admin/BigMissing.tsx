import { q } from '@/lib/db';
import { todayJST } from '@/lib/dates';
import { bigMissing } from '@/lib/bigMissing';
import { lookupBig } from './analytics/actions';
import PendingButton from '@/components/PendingButton';

const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;

/**
 * 🚨 大きいのにまだ公開できていないイベント（2026-12・運営者の依頼：本当に必要なものは必ず入れる）。無ければ出さない。
 * まだ掲載していないものは「探して掲載」（約5円・1日1回まで）。非公開のものはイベントの編集へ（ガイドマップの読み込み・手で補う）。
 */
export default async function BigMissing() {
  const rows = await bigMissing().catch(() => []);
  if (!rows.length) return null;
  const today = todayJST();
  const tried = new Map((await q<{ query: string; found: number }>('SELECT query, found FROM search_lookups WHERE query LIKE $1', [`大:%:${today}`]).catch(() => []))
    .map((r) => [r.query, Number(r.found)]));
  return (
    <section className="panel small" style={{ margin: '8px 0 12px', borderColor: '#f59e0b' }}>
      <strong>🚨 大きいイベントで、まだ公開できていないもの（{rows.length}件・開催30日以内）</strong>
      <p className="muted small" style={{ margin: '4px 0 6px' }}>
        警察の交通規制のお知らせに載っているもの・まとめサイトの名簿で「大」のものです。ふだんは自動で探し・作り・公開します（見つからなければ1週間おきに探し直し）。
        急ぐものは「探して掲載」（1回 約5円）か、イベントの編集でガイドマップの読み込み・手で補ってください。
      </p>
      <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
        {rows.map((r) => {
          const t = tried.get(`大:${r.pref}:${r.name}:${today}`);
          return (
            <li key={`${r.pref}${r.name}`} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', padding: '4px 0', borderTop: '1px solid #eef0f3' }}>
              <span style={{ flex: '1 1 260px' }}>
                <b>{r.name}</b> <span className="muted">（{r.pref}・{md(r.start)}{r.end !== r.start ? `〜${md(r.end)}` : ''}・{r.from}）</span><br />
                <span className="muted">{r.reason}</span>
              </span>
              {r.eventId ? <a className="btn" href={`/admin/events/${r.eventId}`}>編集する</a>
                : t === undefined ? (
                  <form action={lookupBig}>
                    <input type="hidden" name="pref" value={r.pref} /><input type="hidden" name="name" value={r.name} />
                    <input type="hidden" name="place" value={r.place} /><input type="hidden" name="end" value={r.end} />
                    <PendingButton pending="探しています…">探して掲載</PendingButton>
                  </form>
                ) : t > 0 ? <span style={{ color: '#15803d', fontWeight: 700 }}>✓ 公式ページ {t}件を自動収集へ</span>
                  : <span className="muted">探しましたが見つかりませんでした</span>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
