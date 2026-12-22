let ok: boolean | undefined
/** Can this device show 3D? (An old tablet, or graphics switched off: then the booklet is used.) */
export function has3D(): boolean {
  if (ok === undefined) {
    try {
      const gl = document.createElement('canvas').getContext('webgl2')
      ok = !!gl
      gl?.getExtension('WEBGL_lose_context')?.loseContext()
    } catch { ok = false }
  }
  return ok
}
