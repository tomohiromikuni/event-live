/**
 * ライブ・試合のページの段階（運営者の依頼・見本で決定 2026-12-31・v25.5）：入場前 → 公演中 → 帰り。
 * 入場前＝その日の開演まで（2回目の公演は開場から）、帰り＝帰りの時間帯（lib/homeward.ts）。画面でも使うので、サーバーだけのものは読まない。
 */
export type Phase = 'pre' | 'gate' | 'show' | 'home';
export type PhaseInfo = {
  /** 開催日か（前の日までは pre） */ on: boolean;
  gate: [number, number][]; home: [number, number][];
  /** 今日の帰りの時間帯がぜんぶ終わる時刻（無ければ 0） */ over: number;
  /** 開演時刻が公式に未確認の日：「帰り」へ自動では切り替えず、来場者が段を押して選ぶ（v31.6） */ free?: boolean;
};
const H = 3600_000;
const within = (n: number) => ([a, b]: [number, number]) => a <= n && n < b;
export const homeNow = (n: number, i: PhaseInfo) => i.home.some(within(n));
export function phaseAt(n: number, i: PhaseInfo): Phase {
  if (!i.on) return 'pre';
  if (i.free) return i.gate.some(within(n)) ? 'gate' : 'show';
  const h = i.home.filter(within(n)).pop(), g = i.gate.find(within(n));
  // 1日2回公演：1回目の帰りと2回目の入場が重なったら、入場を先に（0時からの入場の時間帯は、前の日の年越し公演の帰りより後ろ）
  if (h && !(g && g[0] > h[0] && (g[0] + 9 * H) % (24 * H) !== 0)) return 'home';
  if (g) return 'gate';
  return i.over && n >= i.over ? 'home' : 'show';
}
/** 段階が変わったときの合図（写真の上の見出し・帰りのカードが聞く） */
export const PHASE_EVENT = 'evenow:phase';
