/** 表示しない種類（主催者の要望で「駐車場だけ」などにする・2026-12）。駐車場は外せない（イベナウのいちばんの情報のため） */
export const HIDEABLE = ['toilet', 'shuttle'] as const;
export function hiddenCats(v: string | null | undefined): Set<string> {
  return new Set((v ?? '').split(',').map((x) => x.trim()).filter((x) => (HIDEABLE as readonly string[]).includes(x)));
}
