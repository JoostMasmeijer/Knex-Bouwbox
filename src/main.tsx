import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { Oops } from './components/Oops'
import { adoptBoxes } from './lib/books'
import './styles.css'

// The house-style trial is over (Bouwkoffer chosen): forget the old choice.
try { localStorage.removeItem('bouwbox.theme') } catch { /* ignore */ }

createRoot(document.getElementById('root')!).render(<StrictMode><Oops><App /></Oops></StrictMode>)
adoptBoxes()

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {})
  })
}

// Stop Safari's own pinch-zoom of the whole app; the reader has its own zoom.
document.addEventListener('gesturestart', (e) => e.preventDefault())
