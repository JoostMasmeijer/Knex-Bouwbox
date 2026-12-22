import { models3dFor } from '../data/models3d'
import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback, useRef, useState } from 'react'
import { FrameViewer, type FrameInfo, type FrameViewerHandle } from '../components/FrameViewer'
import { ModelThumb } from '../components/ModelThumb'
import { buildFor } from '../data/builds'
import { toDutch } from '../data/names-nl'
import { modelAt, type Model } from '../lib/contents'
import { db, setProgress, thumbId, type Book, type BuildStatus } from '../lib/db'
import type { PDFDocumentProxy } from '../lib/pdf'
import { go } from '../lib/route'
import { getMode, setMode, useSetting } from '../lib/settings'
import { useBookDoc } from '../lib/useBookDoc'
import { useWakeLock } from '../lib/wakelock'

export function Reader({ id, startPage }: { id: string; startPage?: number }) {
  const { book, phase, doc, retry, attach } = useBookDoc(id)
  const fileRef = useRef<HTMLInputElement>(null)

  if (book === null) {
    return (
      <div className="reader-msg">
        <h1>Dit boekje bestaat niet (meer)</h1>
        <a className="btn pri big" href="#/">Naar alle modellen</a>
      </div>
    )
  }
  if (!book) return null

  if (phase.kind !== 'ready' || !doc) {
    return (
      <div className="reader-msg">
        <button className="back" onClick={() => go({ name: 'home' })} aria-label="Terug">←</button>
        <h1>{book.title}</h1>
        {phase.kind === 'downloading' && (
          <>
            <p>Boekje ophalen… daarna werkt het ook zonder internet.</p>
            <div className="progress"><div style={{ width: `${Math.round(phase.progress * 100)}%` }} /></div>
          </>
        )}
        {phase.kind === 'loading' && <p>Boekje openen…</p>}
        {phase.kind === 'error' && (
          <>
            <p className="warn">{phase.message}</p>
            <div className="actions col">
              <button className="btn pri big" onClick={retry}>Opnieuw proberen</button>
              <button className="btn big" onClick={() => fileRef.current?.click()}>Kies de PDF zelf</button>
              {book.sourceUrl && <a className="btn" href={book.sourceUrl} target="_blank" rel="noreferrer">Open op de website ↗</a>}
            </div>
            <p className="mute small">Tip: open het boekje op de website, deel het naar Bestanden, en kies het hier met "Kies de PDF zelf".</p>
            <input ref={fileRef} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) attach(f) }} />
          </>
        )}
      </div>
    )
  }

  return <ReaderView book={book} doc={doc} startPage={startPage} />
}

function ReaderView({ book, doc, startPage }: { book: Book; doc: PDFDocumentProxy; startPage?: number }) {
  const n = doc.numPages
  const mode = useSetting(getMode)
  const awake = useWakeLock()
  const viewer = useRef<FrameViewerHandle>(null)
  const [info, setInfo] = useState<FrameInfo>()
  const [sheet, setSheet] = useState<'models' | null>(null)
  const progress = useLiveQuery(() => db.progress.where('bookId').equals(book.id).toArray(), [book.id])
  const statusOf = (m: Model) => progress?.find((x) => x.id === thumbId(book.id, m.page))?.status
  const [start] = useState(() => ({ page: Math.min(n, Math.max(1, startPage ?? book.lastPage ?? 1)), frame: 0 }))

  const models = book.models ?? []
  const page = info?.page ?? start.page
  const model = modelAt(models, page)
  const modelName = model && !model.ideasOnly ? toDutch(model.name) : undefined
  const model3d = model && !model.ideasOnly ? models3dFor(book.code, model.page, model.endPage)[0] : undefined

  const onChange = useCallback((i: FrameInfo) => {
    setInfo(i)
    db.books.update(book.id, { lastPage: i.page, openedAt: Date.now() })
    history.replaceState(null, '', `#/boekje/${encodeURIComponent(book.id)}/${i.page}`)
  }, [book.id])

  const steps = info?.panel?.steps ?? []
  const where = info?.panel?.hero
    ? 'zo wordt het'
    : info?.panel?.final
      ? 'klaar!'
      : steps.length
      ? `stap ${steps[0]}${steps.length > 1 ? `–${steps[steps.length - 1]}` : ''}`
      : info?.panel
        ? 'zo ziet het er nu uit'
        : info && info.frames > 1 ? `deel ${info.frame + 1} van ${info.frames}` : ''

  const buildId = (m: Model) => buildFor({ bookId: book.id, page: m.page })?.id ?? `${book.id}-${m.page}-0`
  const mark = (m: Model, st: BuildStatus | undefined) => setProgress(book.id, m.page, m.name, st)

  // At the last step of a model: ask how it went.
  const endOfModel = model && !model.ideasOnly && info && info.page === model.endPage && info.frame === info.frames - 1
  const status = model ? statusOf(model) : undefined

  return (
    <div className="reader">
      <header className="rbar">
        <button className="back" onClick={() => go(modelName && model ? { name: 'build', id: buildId(model) } : { name: 'home' })} aria-label="Terug">←</button>
        <div className="rtitle">
          <strong>{modelName ?? book.title}</strong>
          <small>{modelName ? book.title : book.code ? `Set ${book.code}` : ''}</small>
        </div>
        <div className="seg" role="group" aria-label="Weergave">
          <button aria-pressed={mode === 'stappen'} onClick={() => setMode('stappen')}>Stappen</button>
          <button aria-pressed={mode === 'pagina'} onClick={() => setMode('pagina')}>Pagina</button>
        </div>
        {model3d && <button className="btn sm btn3d" onClick={() => go({ name: 'model3d', id: model3d.id })} aria-label={`${toDutch(model3d.name)} in 3D bekijken`}>3D</button>}
        {models.length > 0 && <button className="btn sm" onClick={() => setSheet('models')}>Modellen</button>}
      </header>

      <FrameViewer ref={viewer} doc={doc} mode={mode} start={start} onChange={onChange} />

      {model?.ideasOnly && <div className="hint">Deze modellen staan alleen als foto in het boekje, zonder stappen.</div>}
      {endOfModel && model && (
        <div className="donebar" role="group" aria-label={`Klaar met ${toDutch(model.name)}?`}>
          <span>Klaar met {toDutch(model.name)}?</span>
          <button className={'btn sm' + (status === 'gelukt' ? ' on' : '')} aria-pressed={status === 'gelukt'} onClick={() => mark(model, status === 'gelukt' ? undefined : 'gelukt')}>⭐ Gelukt</button>
          <button className={'btn sm' + (status === 'tekort' ? ' on' : '')} aria-pressed={status === 'tekort'} onClick={() => mark(model, status === 'tekort' ? undefined : 'tekort')}>🧩 Stukjes tekort</button>
        </div>
      )}

      <footer className="rfoot">
        <button className="btn flip" onClick={() => viewer.current?.flip(-1)} disabled={info?.atStart} aria-label="Terug">◀</button>
        <div className="pageinfo">
          <input type="range" min={1} max={n} value={page} aria-label="Bladzijde"
            onChange={(e) => viewer.current?.goTo(Number(e.target.value))} />
          <span>blz. {page} / {n}{where ? ` · ${where}` : ''}{awake ? ' · ☀︎' : ''}</span>
        </div>
        <button className="btn flip pri" onClick={() => viewer.current?.flip(1)} disabled={info?.atEnd} aria-label="Verder">▶</button>
      </footer>

      {sheet === 'models' && (
        <div className="sheet" onClick={(e) => { if (e.target === e.currentTarget) setSheet(null) }}>
          <div className="panel" role="dialog" aria-modal="true" aria-label="Modellen in dit boekje">
            <div className="phead">
              <h2>Modellen</h2>
              <button className="x" onClick={() => setSheet(null)} aria-label="Sluiten">×</button>
            </div>
            <ul className="models">
              {models.map((m) => (
                <li key={m.page} className={model === m ? 'here' : undefined}>
                  <button className="model" onClick={() => { setSheet(null); viewer.current?.goTo(m.page) }}>
                    {!m.ideasOnly && <ModelThumb bookId={book.id} page={m.page} endPage={m.endPage} doc={doc} />}
                    <span className="mname">
                      {toDutch(m.name)}
                      <small>{toDutch(m.name) !== m.name ? `${m.name} · ` : ''}{m.ideasOnly ? 'alleen foto’s' : m.endPage > m.page ? `blz. ${m.page}–${m.endPage}` : `blz. ${m.page}`}</small>
                    </span>
                  </button>
                  {!m.ideasOnly && <button className="btn sm" onClick={() => go({ name: 'build', id: buildId(m) })} aria-label={`Meer over ${toDutch(m.name)}`}>{statusOf(m) === 'gelukt' ? '⭐' : statusOf(m) === 'tekort' ? '🧩' : 'Info'}</button>}
                </li>
              ))}
            </ul>
            <p className="mute small">Gevonden in de inhoudsopgave van het boekje.</p>
          </div>
        </div>
      )}

    </div>
  )
}
