import type { Place, PlaceKind } from '../types'
import { mergeOsmAndWikidata, sourceStatus } from './merge'
import { foldSearch } from './search'
import { fetchWikidataPeaks } from './wikidata'

const ENDPOINTS = [
  'https://ovp.dresel.systems/api/interpreter',
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://maps.vk.com/osm/tools/overpass/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
]

const CACHE_PREFIX = 'geopot.overpass.'

export interface OverpassElement {
  type: string
  id: number
  lat?: number
  lon?: number
  center?: { lat: number; lon: number }
  tags?: Record<string, string>
}

interface CachePayload {
  savedAt: number
  places: Place[]
}

export interface PlaceBBox {
  south: number
  west: number
  north: number
  east: number
}

export interface CountryPlacesResult {
  places: Place[]
  stale: boolean
  error: string | null
}

function bboxToken(bbox: PlaceBBox): string {
  return [bbox.south, bbox.west, bbox.north, bbox.east].map((value) => value.toFixed(2)).join(',')
}

function cacheKey(countryCode: string, bbox?: PlaceBBox, locationCentered = false): string {
  if (locationCentered && bbox) return `${CACHE_PREFIX}${countryCode}.${bboxToken(bbox)}`
  return `${CACHE_PREFIX}${countryCode}`
}

export function readOverpassCache(
  countryCode: string,
  bbox?: PlaceBBox,
  locationCentered = false,
): Place[] | null {
  try {
    const keys = [
      cacheKey(countryCode, bbox, locationCentered),
      cacheKey(countryCode),
    ]
    for (const key of keys) {
      const raw = localStorage.getItem(key)
      if (!raw) continue
      const parsed = JSON.parse(raw) as CachePayload
      if (parsed?.places?.length) return parsed.places
    }
    return null
  } catch {
    return null
  }
}

function writeOverpassCache(
  countryCode: string,
  places: Place[],
  bbox?: PlaceBBox,
  locationCentered = false,
): void {
  if (!places.length) return
  try {
    const payload: CachePayload = { savedAt: Date.now(), places }
    localStorage.setItem(cacheKey(countryCode, bbox, locationCentered), JSON.stringify(payload))
    if (locationCentered) localStorage.setItem(cacheKey(countryCode), JSON.stringify(payload))
  } catch {
    // Cache is optional.
  }
}

function kindOf(tags: Record<string, string> | undefined): PlaceKind {
  if (tags?.tourism === 'alpine_hut') return 'hut'
  if (tags?.tourism === 'viewpoint') return 'viewpoint'
  return 'peak'
}

function elevationOf(tags: Record<string, string> | undefined): number | null {
  if (!tags?.ele) return null
  const value = Number.parseFloat(tags.ele.replace(',', '.'))
  return Number.isFinite(value) ? Math.round(value) : null
}

function osmAliases(tags: Record<string, string> | undefined, name: string): string[] {
  if (!tags) return []
  const values = [tags['name:en'], tags['name:sl'], tags.alt_name, tags.official_name, tags.loc_name, tags.int_name]
    .flatMap((value) => (value ? value.split(';') : []))
    .map((value) => value.trim())
    .filter((value) => value && foldSearch(value) !== foldSearch(name))
  return [...new Set(values)]
}

function toPlace(element: OverpassElement, countryCode: string): Place | null {
  const lat = element.lat ?? element.center?.lat
  const lon = element.lon ?? element.center?.lon
  const name = element.tags?.name
  if (lat == null || lon == null || !name) return null
  const kind = kindOf(element.tags)
  const elevation = elevationOf(element.tags)
  const wikidataId = element.tags?.wikidata && /^Q\d+$/.test(element.tags.wikidata)
    ? element.tags.wikidata
    : undefined
  const aliases = osmAliases(element.tags, name)
  const range = element.tags?.mountain_range?.trim()
  return {
    id: `osm-${element.type}-${element.id}`,
    name,
    lat,
    lon,
    elevation,
    distanceKm: null,
    difficulty: 'Unrated',
    region: range || countryCode,
    kind,
    countryCode,
    geology: {
      rock: 'Unknown',
      era: 'Not in OSM',
      notes: 'OpenStreetMap does not provide rock type or geological era for this feature.',
    },
    source: 'osm',
    osmId: `${element.type}/${element.id}`,
    ...(wikidataId ? { wikidataId } : {}),
    ...(elevation != null ? { elevationSource: 'source' as const } : {}),
    ...(aliases.length ? { aliases } : {}),
    ...(range ? { range } : {}),
  }
}

function rankPlaces(places: Place[]): Place[] {
  const peaks = places
    .filter((place) => place.kind === 'peak')
    .sort((a, b) => (b.elevation ?? -1) - (a.elevation ?? -1))
    .slice(0, 40)
  const viewpoints = places.filter((place) => place.kind === 'viewpoint').slice(0, 12)
  const huts = places.filter((place) => place.kind === 'hut').slice(0, 12)
  return [...peaks, ...viewpoints, ...huts]
}

export function localBBox(country: PlaceBBox, center: { lat: number; lon: number }): PlaceBBox {
  const latSpan = Math.min(0.9, Math.max(0.55, country.north - country.south))
  const lonSpan = Math.min(1.2, Math.max(0.7, country.east - country.west))
  const south = Math.max(country.south, center.lat - latSpan / 2)
  const north = Math.min(country.north, center.lat + latSpan / 2)
  const west = Math.max(country.west, center.lon - lonSpan / 2)
  const east = Math.min(country.east, center.lon + lonSpan / 2)
  return { south, west, north, east }
}

function scopeFor(countryCode: string, bbox?: PlaceBBox): { areaLine: string; scope: string } {
  if (bbox) {
    return { areaLine: '', scope: `(${bbox.south},${bbox.west},${bbox.north},${bbox.east})` }
  }
  return {
    areaLine: `area["ISO3166-1"="${countryCode}"][admin_level=2]->.country;\n`,
    scope: '(area.country)',
  }
}

function queryFor(countryCode: string, kind: 'peak' | 'viewpoint' | 'hut', bbox?: PlaceBBox): string {
  const { areaLine, scope } = scopeFor(countryCode, bbox)
  const filter = kind === 'peak'
    ? `node["natural"="peak"]["name"]${scope};`
    : kind === 'viewpoint'
      ? `node["tourism"="viewpoint"]["name"]${scope};`
      : `node["tourism"="alpine_hut"]["name"]${scope};`
  return `[out:json][timeout:20];
${areaLine}(
  ${filter}
);
out center 80;`
}

async function postQuery(endpoint: string, query: string, timeoutMs = 25000): Promise<OverpassElement[]> {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        Accept: 'application/json',
      },
      body: `data=${encodeURIComponent(query)}`,
      signal: controller.signal,
    })
    const text = await response.text()
    if (!response.ok) throw new Error(`Overpass ${response.status}`)
    if (!text.trim().startsWith('{')) throw new Error('Overpass returned a non-JSON response')
    const json = JSON.parse(text) as { elements?: OverpassElement[]; remark?: string }
    if (json.remark && /timed out|runtime error/i.test(json.remark) && !(json.elements ?? []).length) {
      throw new Error('Overpass timed out')
    }
    return json.elements ?? []
  } finally {
    window.clearTimeout(timer)
  }
}

async function firstSuccessful(query: string, timeoutMs = 25000): Promise<OverpassElement[]> {
  const errors: string[] = []
  const tasks = ENDPOINTS.map(async (endpoint) => {
    try {
      const elements = await postQuery(endpoint, query, timeoutMs)
      if (!elements.length) throw new Error('empty')
      return elements
    } catch (error) {
      errors.push(error instanceof Error ? error.message : 'failed')
      throw error
    }
  })

  try {
    return await Promise.any(tasks)
  } catch {
    throw new Error(errors[0] ?? 'Peak lookup is unavailable right now.')
  }
}

export async function queryOverpass(query: string, timeoutMs = 25000): Promise<OverpassElement[]> {
  return firstSuccessful(query, timeoutMs)
}

async function fetchOverpassKind(
  countryCode: string,
  kind: 'peak' | 'viewpoint' | 'hut',
  bbox?: PlaceBBox,
): Promise<Place[]> {
  const elements = await firstSuccessful(queryFor(countryCode, kind, bbox))
  return elements
    .map((element) => toPlace(element, countryCode))
    .filter((place): place is Place => place !== null)
}

async function fetchOverpassPlaces(countryCode: string, bbox?: PlaceBBox): Promise<Place[]> {
  const [peaks, viewpoints, huts] = await Promise.allSettled([
    fetchOverpassKind(countryCode, 'peak', bbox),
    fetchOverpassKind(countryCode, 'viewpoint', bbox),
    fetchOverpassKind(countryCode, 'hut', bbox),
  ])
  const seen = new Set<string>()
  const places = [
    ...(peaks.status === 'fulfilled' ? peaks.value : []),
    ...(viewpoints.status === 'fulfilled' ? viewpoints.value : []),
    ...(huts.status === 'fulfilled' ? huts.value : []),
  ].filter((place) => {
    if (seen.has(place.id)) return false
    seen.add(place.id)
    return true
  })
  const ranked = rankPlaces(places)
  if (ranked.length) return ranked
  throw new Error(
    peaks.status === 'rejected' && peaks.reason instanceof Error
      ? peaks.reason.message
      : 'No named peaks, viewpoints, or huts came back for this country.',
  )
}

export async function fetchCountryPlaces(
  countryCode: string,
  bbox?: PlaceBBox,
  locationCentered = false,
): Promise<CountryPlacesResult> {
  const cached = readOverpassCache(countryCode, bbox, locationCentered)
  const osmTask = fetchOverpassPlaces(countryCode, bbox)
  const wikiTask = fetchWikidataPeaks(countryCode)
  const [osmResult, wikiResult] = await Promise.allSettled([osmTask, wikiTask])

  const osmPlaces = osmResult.status === 'fulfilled' ? osmResult.value : []
  const wikiPlaces = wikiResult.status === 'fulfilled' ? wikiResult.value : []
  const merged = mergeOsmAndWikidata(osmPlaces, wikiPlaces)

  if (merged.length) {
    writeOverpassCache(countryCode, merged, bbox, locationCentered)
    return {
      places: merged,
      stale: false,
      error: sourceStatus(osmPlaces.length, wikiPlaces.length),
    }
  }

  if (cached?.length) {
    return { places: cached, stale: true, error: 'Peak lookup is unavailable right now. Showing the last saved list.' }
  }
  return { places: [], stale: false, error: 'Peak lookup is unavailable right now.' }
}

export function writeMergedCache(
  countryCode: string,
  places: Place[],
  bbox?: PlaceBBox,
  locationCentered = false,
): void {
  writeOverpassCache(countryCode, places, bbox, locationCentered)
}
