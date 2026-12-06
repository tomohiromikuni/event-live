/**
 * 「お願いします」のおじぎのイラスト（ガイドマップの受け付けの枠で使う）。
 * いらすとや「お辞儀をしている猫のイラスト」（運営者の指定・2026-12）。
 * いらすとやの規約：商用可・1つの制作物で20点まで（イベナウで使っているのはこの1点だけ）。
 * 背景を透明にして小さくした public/bow-cat.webp（約7KB）を使う。
 */
export default function BowIllust({ size = 56 }: { size?: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="bow-illust" src="/bow-cat.webp" width={Math.round((size * 125) / 168)} height={size} alt="" aria-hidden="true" loading="lazy" decoding="async" />
  );
}
