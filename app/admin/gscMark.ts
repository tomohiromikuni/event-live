'use client';
import { useEffect, useState } from 'react';

const KEY = 'evenow_gsc_done';
const read = (): string[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[]; } catch { return []; } };
const write = (a: string[]) => { try { localStorage.setItem(KEY, JSON.stringify(a.slice(-300))); } catch { /* 覚えられない端末はサーバーの記録だけ */ } };
const send = async (slug: string) => {
  const r = await fetch(`/admin/gsc-done?slug=${encodeURIComponent(slug)}`, { method: 'POST', keepalive: true });
  if (!r.ok) throw new Error(String(r.status));
  write(read().filter((s) => s !== slug)); // 届いたら端末の控えは消す
};
/** コピーしたページを済みにする。電波が切れても、端末に控えて次に開いたときに送り直す（同じページを2回出さない） */
export function markGsc(slug: string) {
  write([...new Set([...read(), slug])]);
  void send(slug).catch(() => {});
}
/** まだサーバーに届いていない「済み」を一覧から外し、送り直す */
export function useGscGone(): [string[], (slug: string) => void] {
  const [gone, setGone] = useState<string[]>([]);
  useEffect(() => { const a = read(); if (a.length) { setGone(a); a.forEach((s) => void send(s).catch(() => {})); } }, []);
  return [gone, (slug) => setGone((g) => [...g, slug])];
}
