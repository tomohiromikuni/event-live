import { makeTx, type Lang } from '@/lib/i18n';
import type { Theme } from '@/lib/themes';

/** ページ上部のテーマ写真（イメージ）。押すと会場マップへ（地図があるとき） */
export default function ThemeThumb({ theme, mapLink, lang = 'ja' }: { theme: Theme; mapLink: boolean; lang?: Lang }) {
  const en = lang !== 'ja';
  const tx = makeTx(lang);
  const body = (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/themes/${theme.key}.webp`} alt="" width={1200} height={480} fetchPriority="high" />
      {mapLink && <span className="mt-open">{en ? tx('🗺️ Venue map') : '🗺️ 会場マップを見る'}</span>}
    </>
  );
  return (
    <figure className="event-thumb theme-thumb">
      {mapLink ? <a href="#map" aria-label={en ? tx('Venue map') : '会場マップを見る'}>{body}</a> : body}
      {/* 写真の出典（作者・ライセンス）は写真の上に重ねず、ページのいちばん下に書く（運営者の判断・2026-12） */}
    </figure>
  );
}
