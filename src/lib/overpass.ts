import type { Place, PlaceKind } from '../types'
import { fetchWikidataPeaks } from './wikidata'

const ENDPOINTS = [
  'https://maps.vk.com/osm/tools/overpass/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass-api.de/api/interpreter',
  'https://ovp.dresel.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
]

const CACHE_PREFIX = 'geopot.overpass.'

interface OverpassElement {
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

function cacheKey(countryCode: string): string {
  return `${CACHE_PREFIX}${countryCode}`
}

export function readOverpassCache(countryCode: string): Place[] | null {
  try {
    const raw = localStorage.getItem(cacheKey(countryCode))
    if (!raw) return null
    const parsed = JSON.parse(raw) as CachePayload
    if (!parsed?.places?.length) return null
    return parsed.places
  } catch {
    return null
  }
}

function writeOverpassCache(countryCode: string, places: Place[]): void {
  try {
    const payload: CachePayload = { savedAt: Date.now(), places }
    localStorage.setItem(cacheKey(countryCode), JSON.stringify(payload))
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

function toPlace(element: OverpassElement, countryCode: string): Place | null {
  const lat = element.lat ?? element.center?.lat
  const lon = element.lon ?? element.center?.lon
  const name = element.tags?.name
  if (lat == null || lon == null || !name) return null
  const kind = kindOf(element.tags)
  return {
    id: `osm-${element.type}-${element.id}`,
    name,
    lat,
    lon,
    elevation: elevationOf(element.tags),
    distanceKm: null,
    difficulty: 'Unrated',
    region: countryCode,
    kind,
    countryCode,
    geology: {
      rock: 'Unknown',
      era: 'Not in OSM',
      notes: 'OpenStreetMap does not provide rock type or geological era for this feature.',
    },
    source: 'osm',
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
  const latSpan = Math.min(2.2, Math.max(0.8, country.north - country.south))
  const lonSpan = Math.min(3.0, Math.max(1.0, country.east - country.west))
  const south = Math.max(country.south, center.lat - latSpan / 2)
  const north = Math.min(country.north, center.lat + latSpan / 2)
  const west = Math.max(country.west, center.lon - lonSpan / 2)
  const east = Math.min(country.east, center.lon + lonSpan / 2)
  return { south, west, north, east }
}

function queryFor(countryCode: string, bbox?: PlaceBBox): string {
  const scope = bbox
    ? `(${bbox.south},${bbox.west},${bbox.north},${bbox.east})`
    : '(area.country)'
  const areaLine = bbox ? '' : `area["ISO3166-1"="${countryCode}"][admin_level=2]->.country;\n`
  return `[out:json][timeout:25];
${areaLine}(
  node["natural"="peak"]["name"]${scope};
  nwr["tourism"="viewpoint"]["name"]${scope};
  nwr["tourism"="alpine_hut"]["name"]${scope};
);
out center 80;`
}

async function postQuery(endpoint: string, query: string): Promise<OverpassElement[]> {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), 18000)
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
    const json = JSON.parse(text) as { elements?: OverpassElement[] }
    return json.elements ?? []
  } finally {
    window.clearTimeout(timer)
  }
}

async function firstSuccessful(query: string): Promise<OverpassElement[]> {
  const errors: string[] = []
  const tasks = ENDPOINTS.map(async (endpoint) => {
    try {
      const elements = await postQuery(endpoint, query)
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

async function fetchOverpassPlaces(countryCode: string, bbox?: PlaceBBox): Promise<Place[]> {
  const queries = bbox ? [queryFor(countryCode, bbox), queryFor(countryCode)] : [queryFor(countryCode)]
  let lastError = 'Peak lookup is unavailable right now.'
  for (const query of queries) {
    try {
      const elements = await firstSuccessful(query)
      const places = rankPlaces(
        elements
          .map((element) => toPlace(element, countryCode))
          .filter((place): place is Place => place !== null),
      )
      if (places.length) return places
      lastError = 'No named peaks, viewpoints, or huts came back for this country.'
    } catch (error) {
      lastError = error instanceof Error ? error.message : lastError
    }
  }
  throw new Error(lastError)
}

export async function fetchCountryPlaces(
  countryCode: string,
  bbox?: PlaceBBox,
): Promise<{ places: Place[]; stale: boolean; error: string | null }> {
  const cached = readOverpassCache(countryCode)
  const overpassTask = fetchOverpassPlaces(countryCode, bbox).then((places) => ({ source: 'osm' as const, places }))
  const wikiTask = fetchWikidataPeaks(countryCode).then((places) => {
    if (!places.length) throw new Error('Wikidata returned no mountains.')
    return { source: 'wikidata' as const, places }
  })

  try {
    const winner = await Promise.any([overpassTask, wikiTask])
    writeOverpassCache(countryCode, winner.places)
    return {
      places: winner.places,
      stale: false,
      error: winner.source === 'wikidata'
        ? 'Showing Wikidata mountains. OpenStreetMap lookup is busy or slower right now.'
        : null,
    }
  } catch {
    if (cached?.length) {
      return { places: cached, stale: true, error: 'Peak lookup is unavailable right now. Showing the last saved list.' }
    }
    return { places: [], stale: false, error: 'Peak lookup is unavailable right now.' }
  }
}
