import { useEffect, useState } from 'react'

// Small settings kept on this device (localStorage).

export type ReaderMode = 'stappen' | 'pagina'

export interface KidTask {
  bookId: string
  /** First page of the model. */
  page: number
  endPage: number
  name: string
  /** Where the child is: page and step on that page. */
  pos?: { page: number; frame: number }
  done?: boolean
}

const KEYS = { mode: 'bouwbox.mode', kid: 'bouwbox.kid' }
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

function read<T>(k: string): T | undefined {
  try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : undefined } catch { return undefined }
}
function write(k: string, v: unknown) {
  if (v === undefined) localStorage.removeItem(k)
  else localStorage.setItem(k, JSON.stringify(v))
  emit()
}

export const getMode = (): ReaderMode => read<ReaderMode>(KEYS.mode) ?? 'stappen'
export const setMode = (m: ReaderMode) => write(KEYS.mode, m)
export const getKidTask = () => read<KidTask>(KEYS.kid)
export const setKidTask = (t: KidTask | undefined) => write(KEYS.kid, t)

/** Re-renders when a setting changes (also from another tab). */
export function useSetting<T>(get: () => T): T {
  const [v, setV] = useState(get)
  useEffect(() => {
    const on = () => setV(get())
    listeners.add(on)
    window.addEventListener('storage', on)
    return () => { listeners.delete(on); window.removeEventListener('storage', on) }
  }, [get])
  return v
}
