import Link from 'next/link';
import type { Metadata } from 'next';
import { ItemList } from '@/components/EventCard';
import { cardFacts, listGenres, NEAR_DAYS, searchEvents } from '@/lib/queries';
import SearchBeacon from '@/components/SearchBeacon';
import SearchSuggest from '@/components/SearchSuggest';
import Pager from '@/components/Pager';

export const dynamic = 'force-dynamic';
// 検索結果のページは中身が条件で変わる薄いページなので、検索エンジンには登録しない（リンク先のイベントページはたどってもらう）

type SP = { q?: string; genre?: string; pref?: string; when?: string; date?: string; page?: string };
export async function generateMetadata({ searchParams }: { searchParams: Promise<SP> }): Promise<Metadata> {
  const q = (await searchParams).q?.trim().slice(0, 40);
  return { title: q ? `「${q}」の駐車場・トイレ・混雑` : 'イベントを探す', robots: { index: false, follow: true } };
}
/** 1ページに出す件数（縦に長くならないように） */
const PER_PAGE = 10;
const WHEN_LABEL: Record<string, string> = { today: '今日', weekend: '今週末', upcoming: '今後', later: `${NEAR_DAYS}日より先` };

export default async function SearchPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const params: SP = { q: sp.q?.slice(0, 100), genre: sp.genre, pref: sp.pref, when: sp.date ? undefined : sp.when, date: sp.date };
  const page = Math.max(1, Math.floor(Number(sp.page)) || 1);
  if (params.date && !/^\d{4}-\d{2}-\d{2}$/.test(params.date)) params.date = undefined;
  // 条件なし（「すべて見る」）は直近（90日以内）だけを出し、それより先は件数とリンクにまとめる
  const plain = !params.q && !params.genre && !params.pref && !params.when && !params.date;
  const [genres, results, later] = await Promise.all([listGenres(), searchEvents({ ...params, when: plain ? 'near' : params.when, limit: 300 }),
    plain ? searchEvents({ when: 'later', limit: 300 }).then((r) => r.length) : Promise.resolve(0)]);
  const genre = genres.find((g) => g.slug === params.genre);
  const pages = Math.max(1, Math.ceil(results.length / PER_PAGE));
  const cur = Math.min(page, pages);
  const shown = results.slice((cur - 1) * PER_PAGE, cur * PER_PAGE);
  // カードの札（載っている駐車場・トイレの数・臨時／仮設・直近の現地投稿）。表示する分だけ数える
  const facts = await cardFacts(shown.map((e) => e.id)).catch(() => undefined);
  const now = Date.now();
  const pageHref = (n: number) => `/search?${new URLSearchParams(Object.entries({ ...params, page: n > 1 ? String(n) : undefined }).filter(([, v]) => v) as [string, string][])}`;
  const conds = [params.q && `「${params.q}」`, genre?.name, params.pref, params.when && WHEN_LABEL[params.when], params.date].filter(Boolean);

  return (
    <div className="container">
      {params.q ? <SearchBeacon q={params.q} count={results.length} /> : null}
      <h1 className="page-title">イベントを探す</h1>
      {/* 方針：イベント名で探して詳細ページへ。ジャンル・期間・都道府県の絞り込みは画面から外した（?pref= などのURLはそのまま使える） */}
      <form className="filters" action="/search">
        <div className="search-box">
          <SearchSuggest defaultValue={params.q ?? ''} placeholder="イベント名・地名で探す（例：札幌）" label="イベント名" />
          <button className="btn pop" type="submit">検索</button>
        </div>
      </form>

      <div className="section-head result-head">
        <h2>{conds.length ? conds.join('・') : `開催中・${NEAR_DAYS}日以内のイベント`}<span className="count-badge">{results.length}件</span></h2>
        {conds.length > 0 && <Link href="/search">条件をクリア</Link>}
      </div>
      {results.length > 0 ? <><ItemList events={shown} empty="" facts={facts} now={now} /><Pager page={cur} pages={pages} href={pageHref} />
        {later > 0 && <p className="more-later"><Link href="/search?when=later">もっと先のイベント（{later}件）→</Link></p>}</> : (
        <div className="empty">
          {params.q ? <>「{params.q}」に一致するイベントは、まだ掲載していません。</> : '条件に一致するイベントは見つかりませんでした。'}
          <br /><span className="small">掲載してほしいイベントがあれば <Link href="/contact" style={{ textDecoration: 'underline' }}>お問い合わせ</Link> からお知らせください。</span>
        </div>
      )}
    </div>
  );
}
