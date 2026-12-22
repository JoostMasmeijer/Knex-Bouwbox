import { useRef, useState } from 'react'
import { PartIcon } from '../components/PartIcon'
import { Knex3D, type Knex3DHandle } from '../components/Knex3D'
import { model3dById, models3dFor } from '../data/models3d'
import { toDutch } from '../data/names-nl'
import { partsFor } from '../lib/knex3d'
import { go } from '../lib/route'

// A model in 3D: turn it all the way round, zoom in, and build it step by step.
// The last "step" (⭐) shows the finished model.

export function Model3DPage({ id }: { id: string }) {
  const model = model3dById(id)
  const [step, setStep] = useState(1)
  const view = useRef<Knex3DHandle>(null)
  const back = () => (history.length > 1 ? history.back() : go({ name: 'home' }))

  if (!model) {
    return (
      <div className="reader-msg">
        <p>Dit model is er (nog) niet in 3D.</p>
        <button className="btn pri" onClick={() => go({ name: 'home' })}>Naar mijn boekjes</button>
      </div>
    )
  }

  const done = step > model.steps
  // Other 3D models on the same booklet page (IJshoorntje and Vis).
  const siblings = models3dFor(model.code, model.page).filter((m) => m.id !== model.id)
  const parts = partsFor(model, done ? 0 : step)
  const name = toDutch(model.name)

  return (
    <div className="reader m3d">
      <header className="rbar">
        <button className="back" onClick={back} aria-label="Terug">←</button>
        <div className="rtitle">
          <strong>{name} <span className="tag3d">3D</span></strong>
          <small>Draai met je vinger · knijp om te zoomen</small>
        </div>
        <button className="btn sm" onClick={() => view.current?.reset()} aria-label="Weer recht zetten">⟲</button>
      </header>

      <div className="m3d-stage">
        <Knex3D ref={view} model={model} step={step} className="m3d-canvas" />
        {model.note && <p className="m3d-note">{model.note}</p>}
        {siblings.length > 0 && (
          <div className="m3d-also">
            {siblings.map((m) => (
              <button key={m.id} className="btn sm" onClick={() => go({ name: 'model3d', id: m.id }, true)}>Ook hier: {toDutch(m.name)}</button>
            ))}
          </div>
        )}
      </div>

      <div className="m3d-parts" aria-label={done ? 'Alle onderdelen' : `Pak voor stap ${step}`}>
          <span className="m3d-label">{done ? 'Alles samen' : 'Pak:'}</span>
          {parts.map(({ part, count }) => (
            <span key={part.id} className="m3d-part" title={part.name}>
              <PartIcon part={part} />
              <b>{count}×</b>
              <small>{part.name}</small>
            </span>
          ))}
      </div>

      <footer className="rfoot m3d-foot">
        <button className="btn big" onClick={() => setStep((s) => s - 1)} disabled={step <= 1} aria-label="Vorige stap">◀</button>
        <div className="m3d-steps" role="group" aria-label="Stappen">
          {Array.from({ length: model.steps + 1 }, (_, i) => i + 1).map((s) => (
            <button key={s} aria-pressed={s === step} onClick={() => setStep(s)} aria-label={s > model.steps ? 'Klaar' : `Stap ${s}`}>
              {s > model.steps ? '⭐' : s}
            </button>
          ))}
        </div>
        <button className="btn big pri" onClick={() => setStep((s) => s + 1)} disabled={done} aria-label="Volgende stap">▶</button>
      </footer>
    </div>
  )
}
