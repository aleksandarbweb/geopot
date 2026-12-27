import type { AppStore, CountryMark, HikeLogEntry, HikeMark, LocationPrompt, Place, RockType } from '../types'
import { canonicalCountryCode } from './geo'

const KEY = 'geopot.store.v1'

export const EMPTY_STORE: AppStore = {
  version: 3,
  selectedCountry: 'SI',
  countries: {},
  hikes: {},
  lastLocation: null,
  locationPrompt: 'unset',
  countryNotes: {},
  journalNote: '',
}

function isMark(value: unknown): value is CountryMark {
  return value === 'visited' || value === 'wishlist'
}

function isHikeMark(value: unknown): value is HikeMark {
  return value === 'completed' || value === 'wishlist'
}

function isLocationPrompt(value: unknown): value is LocationPrompt {
  return value === 'unset' || value === 'granted' || value === 'stayed'
}

function isPlaceSource(value: unknown): value is Place['source'] {
  return value === 'curated' || value === 'osm' || value === 'wikidata'
}

function isRockType(value: unknown): value is RockType {
  return value === 'Limestone'
    || value === 'Dolomite'
    || value === 'Flysch'
    || value === 'Karst'
    || value === 'Igneous/Metamorphic'
    || value === 'Unknown'
}

function storeVersion(raw: unknown): number | null {
  if (!raw || typeof raw !== 'object') return null
  const version = (raw as { version?: unknown }).version
  return typeof version === 'number' ? version : null
}

function parseNotes(raw: unknown): Record<string, string> {
  const notes: Record<string, string> = {}
  if (!raw || typeof raw !== 'object') return notes
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === 'string' && value.trim()) notes[canonicalCountryCode(key)] = value
  }
  return notes
}

export function parseStore(raw: unknown): AppStore {
  if (!raw || typeof raw !== 'object') return { ...EMPTY_STORE }
  const data = raw as Partial<AppStore> & { version?: unknown; locationPrompt?: unknown }
  const countries: Record<string, CountryMark> = {}
  if (data.countries && typeof data.countries === 'object') {
    for (const [code, mark] of Object.entries(data.countries)) {
      if (isMark(mark)) countries[canonicalCountryCode(code)] = mark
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
        countryCode: canonicalCountryCode(hike.countryCode ?? ''),
        mark: hike.mark,
        note: typeof hike.note === 'string' ? hike.note : '',
        updatedAt: hike.updatedAt ?? new Date().toISOString(),
        ...(typeof hike.elevation === 'number' || hike.elevation === null ? { elevation: hike.elevation } : {}),
        ...(isPlaceSource(hike.source) ? { source: hike.source } : {}),
        ...(isRockType(hike.rock) ? { rock: hike.rock } : {}),
      }
    }
  }
  return {
    version: 3,
    selectedCountry: typeof data.selectedCountry === 'string' ? canonicalCountryCode(data.selectedCountry) : 'SI',
    countries,
    hikes,
    lastLocation:
      data.lastLocation &&
      typeof data.lastLocation.lat === 'number' &&
      typeof data.lastLocation.lon === 'number'
        ? data.lastLocation
        : null,
    locationPrompt: isLocationPrompt(data.locationPrompt) ? data.locationPrompt : 'unset',
    countryNotes: parseNotes(data.countryNotes),
    journalNote: typeof data.journalNote === 'string' ? data.journalNote : '',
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
    localStorage.setItem(KEY, JSON.stringify({ ...store, version: 3 }))
    return null
  } catch (error) {
    if (error instanceof DOMException && error.name === 'QuotaExceededError') {
      return 'Storage is full. Export your log, then remove unused notes.'
    }
    return 'Could not save locally. Your latest change may be lost after reload.'
  }
}

export function exportStore(store: AppStore): void {
  const payload = { ...store, version: 3 as const }
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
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
  const version = storeVersion(parsed)
  if (version !== 1 && version !== 2 && version !== 3) {
    throw new Error('This file is not a GeoPot backup.')
  }
  return parseStore(parsed)
}
