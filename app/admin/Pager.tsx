import Link from 'next/link';

/** 管理画面の一覧のページ分け（運営者の依頼 2026-12：1ページ50件・前へ／次へ） */
export const PER_PAGE = 50;
export const pageOf = (v: string | undefined) => Math.max(1, Math.floor(Number(v) || 1));

export default function Pager({ page, total, href, per = PER_PAGE }: { page: number; total: number; href: (page: number) => string; per?: number }) {
  const last = Math.max(1, Math.ceil(total / per));
  if (total <= per) return total ? <p className="pager muted small">全{total.toLocaleString('ja-JP')}件</p> : null;
  const from = (page - 1) * per + 1, to = Math.min(total, page * per);
  // 近くのページ番号（最初・最後・いまの前後2つ）
  const nums = [...new Set([1, page - 2, page - 1, page, page + 1, page + 2, last])].filter((n) => n >= 1 && n <= last).sort((a, b) => a - b);
  return (
    <nav className="pager" aria-label="ページ">
      <span className="muted small">全{total.toLocaleString('ja-JP')}件・{from.toLocaleString('ja-JP')}〜{to.toLocaleString('ja-JP')}件目</span>
      {page > 1 ? <Link href={href(page - 1)}>‹ 前へ</Link> : <span className="off">‹ 前へ</span>}
      {nums.map((n, i) => (
        <span key={n} className="pager-nums">
          {i > 0 && n - nums[i - 1] > 1 && <span className="muted">…</span>}
          {n === page ? <strong aria-current="page">{n}</strong> : <Link href={href(n)}>{n}</Link>}
        </span>
      ))}
      {page < last ? <Link href={href(page + 1)}>次へ ›</Link> : <span className="off">次へ ›</span>}
    </nav>
  );
}
