'use client';
import { useEffect, useState } from 'react';

/** Google マップの検索を開くだけのボタン（0円・Places API は使わない）。iPhone・iPad は同じタブで開く（新しいタブだとアプリに渡らないため） */
export default function MapLink({ q, children }: { q: string; children: React.ReactNode }) {
  const [ios, setIos] = useState(false);
  useEffect(() => { setIos(/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)); }, []);
  return <a className="map-go" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`} {...(ios ? {} : { target: '_blank' })} rel="noopener noreferrer">{children}</a>;
}
