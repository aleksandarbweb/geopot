export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function flyToDuration(normalMs = 900): number {
  return prefersReducedMotion() ? 0 : normalMs
}

export function overlayDurationMs(normalMs = 200): number {
  if (prefersReducedMotion()) return 0
  return Math.min(250, Math.max(150, normalMs))
}

export const BOOT_LINE_MS = 400
export const BOOT_SESSION_KEY = 'geopot.boot.survey'
