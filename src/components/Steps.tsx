import type { ReactNode } from 'react'

/** Back, a bar that fills up, and on. Drag or tap the bar to jump (parents only). */
export function Steps({ at, total, onGo, onEnd, end, jump, label = 'Stap' }: {
  /** 1-based step. */ at: number; total: number; onGo: (n: number) => void; onEnd?: () => void; end?: ReactNode; jump?: boolean; label?: string
}) {
  const last = at >= total
  return (
    <footer className="steps">
      <button className="steps-back" onClick={() => onGo(at - 1)} disabled={at <= 1} aria-label="Terug">◀</button>
      <div className="steps-mid">
        <div className="steps-bar" aria-hidden="true">
          {Array.from({ length: total }, (_, i) => <i key={i} className={i < at - 1 ? 'done' : i === at - 1 ? 'now' : ''} />)}
        </div>
        {jump && <input type="range" min={1} max={total} value={at} onChange={(e) => onGo(Number(e.target.value))} aria-label={label} />}
        <span className="steps-text">{label} {at} van {total}</span>
      </div>
      <button className={'steps-next' + (last ? ' finish' : '')} onClick={() => (last ? onEnd?.() : onGo(at + 1))} disabled={last && !onEnd} aria-label={last ? 'Klaar' : 'Verder'}>
        {last ? (end ?? '🏁') : '▶'}
      </button>
    </footer>
  )
}
