/**
 * 「お願いします」のおじぎの人のイラスト（イベナウのオリジナル・2026-12）。
 * ガイドマップの受け付けの枠で使う。外部の素材は使わず、SVG で描いている（著作権・利用点数の心配がない）。
 */
export default function BowIllust({ size = 56 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      {/* ぺこりの線 */}
      <path d="M40 9 l3 -5 M46 12 l5 -3 M48 19 l6 0" stroke="#f59e0b" strokeWidth="2.4" strokeLinecap="round" fill="none" />
      {/* 足 */}
      <path d="M33 44 L32 59 M39 44 L40 59" stroke="#3b3f5c" strokeWidth="6" strokeLinecap="round" />
      <path d="M28.5 60 h6 M37.5 60 h6" stroke="#1d1d2b" strokeWidth="3.4" strokeLinecap="round" />
      {/* からだ（前にかがむ） */}
      <path d="M41 45 C42 36 36 26 24 22 C19 21 16 25 18 29 C22 36 29 41 31 46 Z" fill="#e0245e" stroke="#1d1d2b" strokeWidth="2" strokeLinejoin="round" />
      {/* 腕（下に垂らして手をそろえる） */}
      <path d="M25 27 C25 33 26 38 27 41" stroke="#e0245e" strokeWidth="5.5" strokeLinecap="round" fill="none" />
      <path d="M25 27 C25 33 26 38 27 41" stroke="#1d1d2b" strokeWidth="1.2" strokeLinecap="round" fill="none" opacity="0.35" />
      <circle cx="27.3" cy="43" r="3" fill="#ffd9b8" stroke="#1d1d2b" strokeWidth="1.6" />
      {/* 頭（下を向く） */}
      <circle cx="15" cy="23" r="8.5" fill="#ffd9b8" stroke="#1d1d2b" strokeWidth="2" />
      <path d="M8 20 C9 13 18 11 22 17 C23 20 22 22 21 23 C18 19 13 18 8 20 Z" fill="#3a2a20" />
      {/* 閉じた目とほっぺ */}
      <path d="M11 26 q2 1.6 4 0" stroke="#1d1d2b" strokeWidth="1.6" strokeLinecap="round" fill="none" />
      <circle cx="11.5" cy="29" r="1.6" fill="#ff9aa8" />
    </svg>
  );
}
