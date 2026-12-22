import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import BuildStage from '../components/BuildStage'
import { Steps } from '../components/Steps'
import { BUILDS } from '../data/builds'
import { model3dById } from '../data/models3d'
import { toDutch } from '../data/names-nl'
import { db, setProgress, thumbId } from '../lib/db'
import { go } from '../lib/route'
import { getBusy, setBusy } from '../lib/settings'
import { useWakeLock } from '../lib/wakelock'
import { has3D } from '../lib/webgl'

/** Building a model in 3D, step by step; ends with the finished model to turn round. */
export function Model3DPage({ id }: { id: string }) {
  const model = model3dById(id)
  const build = BUILDS.find((b) => b.m3d === id)
  const [step, setStepState] = useState(() => Math.min(model?.steps ?? 1, getBusy().find((x) => x.id === build?.id && !x.book)?.step ?? 1))
  const setStep = (n: number) => { setStepState(n); if (build && model) setBusy(build.id, n > model.steps ? undefined : n) }
  useWakeLock()
  const status = useLiveQuery(() => (build ? db.progress.get(thumbId(build.bookId, build.page, build.part)) : undefined), [build?.id])?.status
  const back = () => go(build ? { name: 'build', id: build.id } : { name: 'home' }, true)

  if (!model || !build) {
    return (
      <div className="reader-msg">
        <p>Dit model is er (nog) niet in 3D.</p>
        <button className="btn pri" onClick={() => go({ name: 'home' })}>Naar alle modellen</button>
      </div>
    )
  }
  if (!has3D()) {
    return (
      <div className="reader-msg">
        <p>Dit apparaat kan geen 3D laten zien.</p>
        <button className="btn pri" onClick={back}>Terug naar {build.dutch}</button>
      </div>
    )
  }
  const done = step > model.steps
  return (
    <div className="reader">
      <header className="rbar">
        <button className="back" onClick={back} aria-label="Terug">←</button>
        <div className="rtitle">
          <strong>{toDutch(model.name)}</strong>
          <small>{done ? 'Klaar! Draai hem rond met je vinger' : 'Draaien met je vinger, zoomen met twee'}</small>
        </div>
      </header>
      <BuildStage model={model} step={step} names className="grow" />
      {done ? (
        <div className="finish">
          <button className={'btn big' + (status === 'gelukt' ? ' on' : ' pri')} aria-pressed={status === 'gelukt'}
            onClick={() => setProgress(build.bookId, build.page, build.name, status === 'gelukt' ? undefined : 'gelukt', build.part)}>
            {status === 'gelukt' ? '⭐ Gebouwd' : '⭐ Gelukt!'}
          </button>
          <button className="btn big" onClick={() => setStep(1)}>↺ Opnieuw</button>
        </div>
      ) : <Steps at={step} total={model.steps} onGo={setStep} onEnd={() => setStep(model.steps + 1)} jump />}
    </div>
  )
}
