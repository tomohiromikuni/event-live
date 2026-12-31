'use client';
import { useSyncExternalStore } from 'react';
import type { LineNow } from './goods';

/** 出口の状況を、帰りの混雑のカード（HomeCard＝投稿する所）から館内図（VenueFloor）へ渡す。帰りの時間帯のあいだだけ入る */
export type ExitNow = { floor: string; of: Record<string, LineNow | null> };
let cur: ExitNow | null = null;
const subs = new Set<() => void>();
export const setExitNow = (v: ExitNow | null) => { if (v !== cur) { cur = v; subs.forEach((f) => f()); } };
export const useExitNow = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => cur, () => null);
/** 館内図で出口を押した（HomeCard が投稿の画面を開く） */
export const PICK_EXIT = 'evenow:exit';
export const pickExit = (name: string) => window.dispatchEvent(new CustomEvent(PICK_EXIT, { detail: name }));
