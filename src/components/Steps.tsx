import type { ReactNode } from 'react'

/** Back, a bar that fills up, and on. Drag or tap the bar to jump (parents only). */
export function Steps({ at, total, first = at <= 1, last = at >= total!, onGo, onEnd, end, jump, label = 'Stap' }: {
  /** 1-based step. */ at: number; /** Unknown for a long booklet. */ total?: number; first?: boolean; last?: boolean; onGo: (n: number) => void; onEnd?: () => void; end?: ReactNode; jump?: boolean; label?: string
}) {
  return (
    <footer className="steps">
      <button className="steps-back" onClick={() => onGo(at - 1)} disabled={first} aria-label="Terug">◀</button>
      <div className="steps-mid">
        {total !== undefined && (total <= 20 ? (
          <div className="steps-bar" aria-hidden="true">
            {Array.from({ length: total }, (_, i) => <i key={i} className={i < at - 1 ? 'done' : i === at - 1 ? 'now' : ''} />)}
          </div>
        ) : ( // Too many to draw one by one on a phone.
          <div className="steps-bar long" aria-hidden="true"><b style={{ width: `${(Math.min(at, total) / total) * 100}%` }} /></div>
        ))}
        {jump && <input type="range" min={1} max={total} value={at} onChange={(e) => onGo(Number(e.target.value))} aria-label={label} />}
        {total !== undefined && <span className="steps-text">{label} {at} van {total}</span>}
      </div>
      <button className={'steps-next' + (last ? ' finish' : '')} onClick={() => (last ? onEnd?.() : onGo(at + 1))} disabled={last && !onEnd} aria-label={last ? 'Klaar' : 'Verder'}>
        {last ? (end ?? '🏁') : '▶'}
      </button>
    </footer>
  )
}
