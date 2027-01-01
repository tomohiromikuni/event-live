/** いまの様子の1件（運営者の依頼 2027-01-01「前みたいに色でそれぞれ出ていたほうが見やすい」・v29.5）：混み具合の色の帯を1枚ずつ。30分を過ぎた投稿は灰色・まだ投稿が無いものは点線 */
export default function BoardRow({ icon, name, pill, color, sub, ago, old, note, go }: { icon: string; name: string; pill?: string; color?: string; sub?: string; ago?: string; old?: boolean; note?: string; go: () => void }) {
  return (
    <button type="button" className={`bd-r${pill ? '' : note ? ' nt' : ' no'}${old ? ' old' : ''}`} style={pill && !old ? { background: color } : undefined} onClick={go}>
      <span><small><span aria-hidden>{icon}</span> {name}</small>{pill ? <b>{old && '⚠️ '}{pill}</b> : !note && <b>まだ投稿なし</b>}{note && <small>{note}</small>}</span>
      {pill && (ago || sub) && <span className="bd-a">{ago && <b>{ago}</b>}{sub && sub.split('・').map((x) => <small key={x}>{x}</small>)}</span>}<em aria-hidden>›</em>
    </button>
  );
}
