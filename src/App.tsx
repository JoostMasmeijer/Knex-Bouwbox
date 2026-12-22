import { lazy, Suspense } from 'react'
import { back, canGoBack, useRoute } from './lib/route'
import { getKid, getTablet, useSetting } from './lib/settings'
import { Home } from './pages/Home'
import { Catalog } from './pages/Catalog'
import { BuildPage } from './pages/BuildPage'
import { Storage } from './pages/Storage'
import { Logo } from './components/Logo'

// The reader brings pdf.js (large); load it only when a booklet is opened.
const Reader = lazy(() => import('./pages/Reader').then((m) => ({ default: m.Reader })))
// The 3D viewer brings three.js; load it only when a 3D model is opened.
const Model3DPage = lazy(() => import('./pages/Model3DPage').then((m) => ({ default: m.Model3DPage })))
const KidMode = lazy(() => import('./pages/KidMode').then((m) => ({ default: m.KidMode })))
const KidPicker = lazy(() => import('./pages/KidMode').then((m) => ({ default: m.KidPicker })))
// Only after a "forgot password" link: ask for a new password.
const recoveryLink = /type=recovery/.test(location.hash)
const SetPassword = lazy(() => import('./pages/Family').then((m) => ({ default: m.SetPassword })))

export function App() {
  const route = useRoute()
  const kid = useSetting(getKid)
  const tablet = useSetting(getTablet)
  // Models set up for a child: the app shows only those, until a parent unlocks it.
  if (kid?.models.length) {
    return <Suspense fallback={<div className="kid" />}><KidMode session={kid} /></Suspense>
  }
  // The children's tablet opens on "Wie gaat er bouwen?".
  if (tablet) return <Suspense fallback={<div className="kid" />}><KidPicker /></Suspense>
  if (route.name === 'book') {
    return <Suspense fallback={<div className="reader-msg"><p>Boekje openen…</p></div>}><Reader key={[route.id, route.part ?? 0].join()} id={route.id} startPage={route.page} startPart={route.part} /></Suspense>
  }
  if (route.name === 'model3d') {
    return <Suspense fallback={<div className="reader-msg"><p>3D laden…</p></div>}><Model3DPage key={route.id} id={route.id} /></Suspense>
  }
  return (
    <div className="shell">
      <header className="top">
        <div className="in">
          <a className="brand" href="#/"><Logo /><span>Bouwbox</span></a>
          <nav className="tabs">
            <a className="tab" aria-current={route.name === 'home' || route.name === 'build' ? 'page' : undefined} href="#/">Bouwen</a>
            <a className="tab" aria-current={route.name === 'catalog' ? 'page' : undefined} href="#/dozen">Dozen</a>
            <a className="tab icon" aria-current={route.name === 'storage' ? 'page' : undefined} href="#/instellingen" aria-label="Instellingen">⚙︎</a>
          </nav>
        </div>
      </header>
      {recoveryLink && <Suspense fallback={null}><SetPassword /></Suspense>}
      <main>
        {route.name !== 'home' && (route.name === 'build' || canGoBack()) && <button className="btn backrow" onClick={() => back()}><span aria-hidden="true">←</span> Terug</button>}
        {route.name === 'home' && <Home />}
        {route.name === 'build' && <BuildPage id={route.id} />}
        {route.name === 'catalog' && <Catalog />}
        {route.name === 'storage' && <Storage />}
      </main>
    </div>
  )
}
