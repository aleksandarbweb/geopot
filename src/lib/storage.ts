import type { AppStore, CountryMark, HikeLogEntry, HikeMark } from '../types'

const KEY = 'geopot.store.v1'

export const EMPTY_STORE: AppStore = {
  version: 1,
  selectedCountry: 'SI',
  countries: {},
  hikes: {},
  lastLocation: null,
}

function isMark(value: unknown): value is CountryMark {
  return value === 'visited' || value === 'wishlist'
}

function isHikeMark(value: unknown): value is HikeMark {
  return value === 'completed' || value === 'wishlist'
}

export function parseStore(raw: unknown): AppStore {
  if (!raw || typeof raw !== 'object') return { ...EMPTY_STORE }
  const data = raw as Partial<AppStore>
  const countries: Record<string, CountryMark> = {}
  if (data.countries && typeof data.countries === 'object') {
    for (const [code, mark] of Object.entries(data.countries)) {
      if (isMark(mark)) countries[code] = mark
    }
  }
  const hikes: Record<string, HikeLogEntry> = {}
  if (data.hikes && typeof data.hikes === 'object') {
    for (const [id, entry] of Object.entries(data.hikes)) {
      if (!entry || typeof entry !== 'object') continue
      const hike = entry as Partial<HikeLogEntry>
      if (!hike.placeId || !hike.name || !isHikeMark(hike.mark)) continue
      hikes[id] = {
        placeId: hike.placeId,
        name: hike.name,
        countryCode: hike.countryCode ?? '',
        mark: hike.mark,
        note: typeof hike.note === 'string' ? hike.note : '',
        updatedAt: hike.updatedAt ?? new Date().toISOString(),
      }
    }
  }
  return {
    version: 1,
    selectedCountry: typeof data.selectedCountry === 'string' ? data.selectedCountry : 'SI',
    countries,
    hikes,
    lastLocation:
      data.lastLocation &&
      typeof data.lastLocation.lat === 'number' &&
      typeof data.lastLocation.lon === 'number'
        ? data.lastLocation
        : null,
  }
}

export function loadStore(): AppStore {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return { ...EMPTY_STORE }
    return parseStore(JSON.parse(raw) as unknown)
  } catch {
    return { ...EMPTY_STORE }
  }
}

export function saveStore(store: AppStore): string | null {
  try {
    localStorage.setItem(KEY, JSON.stringify(store))
    return null
  } catch (error) {
    if (error instanceof DOMException && error.name === 'QuotaExceededError') {
      return 'Storage is full. Export your log, then remove unused notes.'
    }
    return 'Could not save locally. Your latest change may be lost after reload.'
  }
}

export function exportStore(store: AppStore): void {
  const blob = new Blob([JSON.stringify(store, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `geopot-backup-${new Date().toISOString().slice(0, 10)}.json`
  link.click()
  URL.revokeObjectURL(url)
}

export async function importStoreFile(file: File): Promise<AppStore> {
  const text = await file.text()
  const parsed = JSON.parse(text) as unknown
  const store = parseStore(parsed)
  if (store.version !== 1) {
    throw new Error('This file is not a GeoPot backup.')
  }
  return store
}
