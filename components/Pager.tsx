import Link from 'next/link';

/** ページ送り（検索結果など）。今のページの前後と最初・最後だけ番号を出す */
export default function Pager({ page, pages, href, labels = { prev: '‹ 前へ', next: '次へ ›' } }: {
  page: number; pages: number; href: (p: number) => string; labels?: { prev: string; next: string };
}) {
  if (pages <= 1) return null;
  const nums = [...new Set([1, page - 1, page, page + 1, pages])].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  return (
    <nav className="pager" aria-label="ページ">
      {page > 1 ? <Link href={href(page - 1)} rel="prev">{labels.prev}</Link> : <span className="off">{labels.prev}</span>}
      {nums.map((n, i) => (
        <span key={n} style={{ display: 'contents' }}>
          {i > 0 && n - nums[i - 1] > 1 && <span className="gap">…</span>}
          {n === page ? <span className="on" aria-current="page">{n}</span> : <Link href={href(n)}>{n}</Link>}
        </span>
      ))}
      {page < pages ? <Link href={href(page + 1)} rel="next">{labels.next}</Link> : <span className="off">{labels.next}</span>}
    </nav>
  );
}
