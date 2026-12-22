import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { partsFor, type Model3D } from '../lib/knex3d'
import { Knex3D } from './Knex3D'
import { partPicture } from './knexPictures'
import { PartIcon } from './PartIcon'

/**
 * Building in 3D, for children and parents: the model fills the screen; below it
 * the parts to take, all to the same scale. Tap a part when you have it.
 */
export default function BuildStage({ model, step, names, className = '' }: { model: Model3D; step: number; names?: boolean; className?: string }) {
  const parts = step >= 1 && step <= model.steps ? partsFor(model, step) : []
  return (
    <div className={'bstage ' + className}>
      <Knex3D model={model} step={step} className="bstage-canvas" />
      {parts.length > 0 && <Tray key={step} parts={parts} names={names} />}
      {parts.length === 0 && step >= 1 && step <= model.steps && <div className="tray"><p className="tray-join">Klik dit deel vast</p></div>}
    </div>
  )
}

function Tray({ parts, names }: { parts: ReturnType<typeof partsFor>; names?: boolean }) {
  const [got, setGot] = useState<Set<string>>(new Set())
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => { setWidth(box.current?.clientWidth ?? 0) }, [])
  useEffect(() => {
    const on = () => setWidth(box.current?.clientWidth ?? 0)
    addEventListener('resize', on)
    return () => removeEventListener('resize', on)
  }, [])
  // As large as fits on one line; two lines when that gets too small.
  const pics = parts.map((p) => partPicture(p.part))
  const units = pics.reduce((n, p) => n + p.w, 0)
  const room = (width || 340) - parts.length * 84 - 20
  const scale = Math.max(46, Math.min(104, room / units, 84 / Math.max(...pics.map((p) => p.h))))
  return (
    <div className="tray" ref={box} role="group" aria-label="Pak deze onderdelen">
      {parts.map(({ part, count }) => {
        const has = got.has(part.id)
        return (
          <button key={part.id} type="button" className={'tray-part' + (has ? ' got' : '')} aria-pressed={has} aria-label={`${count} keer ${part.name}`}
            onClick={() => setGot((s) => { const n = new Set(s); if (has) n.delete(part.id); else n.add(part.id); return n })}>
            <span className="tray-line"><PartIcon part={part} scale={scale} /><b>{count}×</b></span>
            {names && <small>{part.name}</small>}
            <span className="tray-tick" aria-hidden="true">✓</span>
          </button>
        )
      })}
    </div>
  )
}
