import Ico from '@/components/Ico';
import { STATION_LOCKERS } from '@/lib/stationLockers';
import MapLink from './MapLink';

const go = <span className="mc-go" aria-hidden data-open="開く ▾" data-close="閉じる ▴" />;

/**
 * ライブ・試合のページの下の一覧：コインロッカー（運営者の依頼 2027-01-01・v33.2）。
 * 会場の中は公式の案内で場所が分かるものだけ（lib/lockers.ts・none＝公式に「ありません」・places が無ければ未確認と書く）。
 * 駅は、鉄道会社の公式の案内で確かめた所だけ場所を書く（lib/stationLockers.ts・v33.3）。ほかは Google マップの検索だけ（確かめていないので「あります」とは書かない）。
 */
export function LockerRow({ venue, pref, count, none, note, src, stations, children }: { venue: string; pref: string; count: number; none: boolean; note?: string; src?: string; stations: string[]; children?: React.ReactNode }) {
  if (!count && !none && !stations.length) return null;
  return (
    <details className="mc-row" id="lockers" style={{ scrollMarginTop: 70 }}>
      <summary><span className="mc-ic" style={{ background: '#fff6d6' }} aria-hidden><Ico n="locker" /></span>
        <span className="mc-tx"><h2>コインロッカー</h2><small>{count ? `会場に${count}か所` : none ? '会場にはありません' : '会場の中は未確認'}{stations.length > 0 && '・駅の近くも'}</small></span>{go}</summary>
      <div className="mc-body pl">
        <h3>会場</h3>
        {count ? children : <p>{none ? `公式の案内では、会場にコインロッカーはありません。${note ? `${note}。` : ''}` : '公式の案内で、場所を確認できていません。'}{none && src && <a href={src} target="_blank" rel="noopener noreferrer">公式の案内 ↗</a>}</p>}
        {!none && <MapLink q={`${venue} ${pref}`}>📍 会場を Google マップで見る</MapLink>}
        {stations.length > 0 && <><h3>駅の近く</h3>
          {stations.map((s) => { const k = STATION_LOCKERS[s]; return (
            <div key={s} className="pl-st">
              {k && <p><b>{s}</b>{k.at}<a href={k.src} target="_blank" rel="noopener noreferrer">公式の案内 ↗</a></p>}
              <MapLink q={`コインロッカー ${s}`}>🚉 {k ? `${s}を地図で見る` : `${s}のロッカーを探す`} ↗</MapLink>
            </div>); })}</>}
      </div>
    </details>
  );
}

/** グッズ売り場の場所（公式に書かれた名前だけ・文字だけ）。分からない公演では出さない */
export function GoodsPlaceRow({ shops, time, src }: { shops: string[]; time: string; src?: string }) {
  if (!shops.length) return null;
  return (
    <details className="mc-row" id="goods-place">
      <summary><span className="mc-ic" style={{ background: '#fde7ee' }} aria-hidden><Ico n="goods" /></span>
        <span className="mc-tx"><h2>グッズ売り場の場所</h2><small>{shops.length > 1 ? `${shops.length}か所` : shops[0]}</small></span>{go}</summary>
      <div className="mc-body pl">
        <ul>{shops.map((s) => <li key={s}>{s}</li>)}</ul>
        {time && <p>時間：{time}</p>}
        <p className="pl-n">変わることがあります。{src && <a href={src} target="_blank" rel="noopener noreferrer">グッズの案内 ↗</a>}</p>
      </div>
    </details>
  );
}
