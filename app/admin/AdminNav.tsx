'use client';
import Link from 'next/link';
import { APP_VERSION } from '@/lib/version';
import { usePathname, useSearchParams } from 'next/navigation';

type Item = { href: string; label: string; count?: number; match: (path: string, flagged: boolean) => boolean };

export default function AdminNav({ flags, removals, inquiries, candidates = 0, logout }: { flags: number; removals: number; inquiries: number; candidates?: number; logout: () => Promise<void> }) {
  const path = usePathname();
  const flagged = useSearchParams().get('flagged') === '1';
  // メニューは4つのまとまり（運営者の依頼 2026-12：分け方が分かりにくかった）
  const groups: { title: string; items: Item[] }[] = [
    { title: '毎日', items: [
      { href: '/admin', label: 'ホーム', match: (p) => p === '/admin' },
      { href: '/admin/sns/x', label: 'X投稿', match: (p) => p.startsWith('/admin/sns/x') },
      { href: '/admin/inquiries', label: '問い合わせ', count: inquiries, match: (p) => p.startsWith('/admin/inquiries') },
      { href: '/admin/removals', label: '削除依頼', count: removals, match: (p) => p.startsWith('/admin/removals') },
    ] },
    { title: 'イベント', items: [
      { href: '/admin/events', label: 'イベント一覧', match: (p) => p.startsWith('/admin/events') },
      { href: '/admin/candidates', label: '収集した候補', count: candidates, match: (p) => p.startsWith('/admin/candidates') },
      { href: '/admin/import', label: '下書きを貼り付け', match: (p) => p.startsWith('/admin/import') },
    ] },
    { title: '数字', items: [
      { href: '/admin/analytics', label: 'アナリティクス', match: (p) => p.startsWith('/admin/analytics') },
      { href: '/admin/reports', label: '来場者の投稿', count: flags, match: (p) => p.startsWith('/admin/reports') },
      { href: '/admin/searches', label: '検索ワード', match: (p) => p.startsWith('/admin/searches') },
      { href: '/admin/sns', label: 'SNS・シェア', match: (p) => p === '/admin/sns' },
    ] },
    { title: '仕組み', items: [
      { href: '/admin/collect', label: '自動収集', match: (p) => p.startsWith('/admin/collect') },
      { href: '/admin/sources', label: '情報源', match: (p) => p.startsWith('/admin/sources') },
      { href: '/admin/settings', label: '設定', match: (p) => p.startsWith('/admin/settings') },
    ] },
  ];
  const link = (it: Item) => (
    <Link key={it.href} href={it.href} className={it.match(path, flagged) ? 'on' : undefined} aria-current={it.match(path, flagged) ? 'page' : undefined}>
      {it.label}
      {it.count ? <span className="admin-count">{it.count}</span> : null}
    </Link>
  );
  return (
    <nav className="admin-nav" aria-label="管理メニュー">
      <Link href="/admin" className="admin-brand">EVENOW 管理</Link>
      <span className="admin-ver" title="イベナウのバージョン">v{APP_VERSION}</span>
      {groups.map((g) => (
        <div key={g.title} className="admin-nav-sec">
          <p className="admin-nav-title">{g.title}</p>
          <div className="admin-nav-group">{g.items.map(link)}</div>
        </div>
      ))}
      <div className="admin-nav-foot">
        <a href="/" target="_blank" rel="noopener">公開サイト ↗</a>
        <form action={logout}><button type="submit">ログアウト</button></form>
      </div>
    </nav>
  );
}
