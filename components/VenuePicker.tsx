'use client';
import { useEffect, useRef, useState } from 'react';
import type { Map as LMap, Marker } from 'leaflet';

/**
 * 開催場所の修正：地図をタップして、正しい会場の場所を選んでもらう（2026-12）。
 * 送るのは選んだ場所（会場の位置）だけ。利用者の現在地は使わない・送らない。
 * いまイベナウが会場としている位置は、ピンクの点線の丸で見せる。
 */
const TILE = 'https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png';

export default function VenuePicker({ center, hint }: { center?: [number, number] | null; hint?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LMap | null>(null);
  const pin = useRef<Marker | null>(null);
  const [pos, setPos] = useState<[number, number] | null>(null);

  useEffect(() => {
    let off = false;
    import('leaflet').then((L) => {
      if (off || !box.current || mapRef.current) return;
      const map = L.map(box.current, { zoomControl: true, attributionControl: true }).setView(center ?? [36.5, 138], center ? 15 : 5);
      map.attributionControl.setPrefix(false);
      L.tileLayer(TILE, { maxZoom: 18, attribution: '出典：国土地理院' }).addTo(map);
      if (center) L.circle(center, { radius: 150, color: '#e0245e', weight: 2, dashArray: '5 5', fillOpacity: 0.08 }).addTo(map).bindTooltip('いまの会場の位置', { direction: 'top' });
      map.on('click', (e) => {
        const p: [number, number] = [+e.latlng.lat.toFixed(6), +e.latlng.lng.toFixed(6)];
        setPos(p);
        const icon = L.divIcon({ className: 'vp-pick', html: '<span>📍</span>', iconSize: [30, 30], iconAnchor: [15, 28] });
        if (pin.current) pin.current.setLatLng(p); else pin.current = L.marker(p, { icon }).addTo(map);
      });
      mapRef.current = map;
    });
    return () => { off = true; mapRef.current?.remove(); mapRef.current = null; pin.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [center?.[0], center?.[1]]);

  return (
    <div className="venue-picker">
      <div ref={box} className="vp-map" />
      <input type="hidden" name="vp_lat" value={pos ? String(pos[0]) : ''} />
      <input type="hidden" name="vp_lng" value={pos ? String(pos[1]) : ''} />
      <div className="muted small" style={{ marginTop: 4 }}>
        {pos ? <>✅ 場所を選びました。違っていたら、もう一度タップし直してください。<button type="button" className="linklike" onClick={() => { setPos(null); pin.current?.remove(); pin.current = null; }}>選び直す</button></>
          : hint ? <>{hint}</> : <>正しい会場の場所を<b>地図をタップして</b>選んでください（拡大すると選びやすくなります）。ピンクの点線の丸が、いまの会場の位置です。</>}
      </div>
    </div>
  );
}
