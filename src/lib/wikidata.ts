import type { Place } from '../types'

const DOSSIER_PREFIX = 'geopot.dossier.'

interface SparqlBinding {
  item?: { value: string }
  itemLabel?: { value: string }
  itemDescription?: { value: string }
  coord?: { value: string }
  ele?: { value: string }
  rangeLabel?: { value: string }
  aliases?: { value: string }
}

export interface PlaceDossier {
  wikidataId: string
  label?: string
  aliases: string[]
  description?: string
  range?: string
  prominence?: number
  elevation?: number
  wikipediaUrl?: string
  wikidataUrl: string
}

interface WikiEntity {
  id?: string
  labels?: Record<string, { value?: string }>
  aliases?: Record<string, Array<{ value?: string }>>
  descriptions?: Record<string, { value?: string }>
  sitelinks?: Record<string, { title?: string; url?: string }>
  claims?: Record<string, WikiClaim[]>
}

interface WikiClaim {
  mainsnak?: {
    datavalue?: {
      value?: unknown
      type?: string
    }
  }
}

function parsePoint(value: string | undefined): { lat: number; lon: number } | null {
  if (!value) return null
  const match = value.match(/Point\(([-\d.]+)\s+([-\d.]+)\)/i)
  if (!match) return null
  const lon = Number.parseFloat(match[1])
  const lat = Number.parseFloat(match[2])
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null
  return { lat, lon }
}

function wikiId(uri: string | undefined): string | null {
  if (!uri) return null
  const id = uri.split('/').pop()
  return id && /^Q\d+$/.test(id) ? id : null
}

function claimEntityId(claims: WikiClaim[] | undefined): string | null {
  const raw = claims?.[0]?.mainsnak?.datavalue?.value
  if (!raw || typeof raw !== 'object') return null
  const id = (raw as { id?: unknown }).id
  return typeof id === 'string' && /^Q\d+$/.test(id) ? id : null
}

function claimAmount(claims: WikiClaim[] | undefined): number | undefined {
  const raw = claims?.[0]?.mainsnak?.datavalue?.value
  if (!raw || typeof raw !== 'object') return undefined
  const amount = (raw as { amount?: unknown }).amount
  const value = typeof amount === 'string' ? Number.parseFloat(amount) : NaN
  return Number.isFinite(value) ? Math.round(value) : undefined
}

function englishValues(map: Record<string, { value?: string }> | undefined): string | undefined {
  const value = map?.en?.value?.trim()
  return value || undefined
}

function englishAliases(entity: WikiEntity): string[] {
  return (entity.aliases?.en ?? [])
    .map((item) => item.value?.trim() ?? '')
    .filter(Boolean)
}

async function fetchJson(url: string, timeoutMs: number): Promise<unknown> {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })
    if (!response.ok) throw new Error(`Wikidata ${response.status}`)
    return await response.json() as unknown
  } finally {
    window.clearTimeout(timer)
  }
}

async function sparql(query: string, timeoutMs: number): Promise<SparqlBinding[]> {
  const url = `https://query.wikidata.org/sparql?${new URLSearchParams({ query, format: 'json' })}`
  const json = await fetchJson(url, timeoutMs) as { results?: { bindings?: SparqlBinding[] } }
  return json.results?.bindings ?? []
}

export async function fetchWikidataPeaks(countryCode: string): Promise<Place[]> {
  if (!/^[A-Z]{2}$/.test(countryCode)) return []

  const codes = countryCode === 'RS' ? ['RS', 'XK'] : [countryCode]
  const countryMatch = codes.map((code) => `{ ?country wdt:P297 "${code}". }`).join(' UNION ')
  const query = `SELECT ?item ?itemLabel ?itemDescription ?coord ?ele WHERE {
  ${countryMatch}
  ?item wdt:P31 wd:Q8502;
        wdt:P17 ?country;
        wdt:P625 ?coord.
  OPTIONAL { ?item wdt:P2044 ?ele. }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}
ORDER BY DESC(?ele)
LIMIT 48`

  const places: Place[] = []
  const seen = new Set<string>()
  for (const row of await sparql(query, 30000)) {
    const id = wikiId(row.item?.value)
    const name = row.itemLabel?.value
    const point = parsePoint(row.coord?.value)
    if (!id || !name || name === id || /^Q\d+$/.test(name) || !point || seen.has(id)) continue
    seen.add(id)
    const elevationRaw = row.ele?.value ? Number.parseFloat(row.ele.value) : NaN
    const elevation = Number.isFinite(elevationRaw) ? Math.round(elevationRaw) : null
    const description = row.itemDescription?.value && row.itemDescription.value !== name
      ? row.itemDescription.value
      : undefined
    places.push({
      id: `wd-${id}`,
      name,
      lat: point.lat,
      lon: point.lon,
      elevation,
      distanceKm: null,
      difficulty: 'Unrated',
      region: countryCode,
      kind: 'peak',
      countryCode,
      geology: {
        rock: 'Unknown',
        era: 'Not in Wikidata',
        notes: 'Wikidata lists this mountain, but it does not provide rock type or geological era.',
      },
      source: 'wikidata',
      wikidataId: id,
      ...(elevation != null ? { elevationSource: 'source' as const } : {}),
      ...(description ? { description } : {}),
    })
  }
  return places.sort((a, b) => (b.elevation ?? -1) - (a.elevation ?? -1))
}

function dossierCacheKey(id: string): string {
  return `${DOSSIER_PREFIX}${id}`
}

export function readDossierCache(id: string): PlaceDossier | null {
  try {
    const raw = localStorage.getItem(dossierCacheKey(id))
    return raw ? (JSON.parse(raw) as PlaceDossier) : null
  } catch {
    return null
  }
}

function writeDossierCache(dossier: PlaceDossier): void {
  try {
    localStorage.setItem(dossierCacheKey(dossier.wikidataId), JSON.stringify(dossier))
  } catch {
    // Cache is optional.
  }
}

async function fetchEntities(ids: string[]): Promise<Record<string, WikiEntity>> {
  if (!ids.length) return {}
  const url = `https://www.wikidata.org/w/api.php?${new URLSearchParams({
    action: 'wbgetentities',
    ids: ids.join('|'),
    props: 'labels|aliases|descriptions|claims|sitelinks',
    languages: 'en',
    format: 'json',
    origin: '*',
  })}`
  const json = await fetchJson(url, 18000) as { entities?: Record<string, WikiEntity> }
  return json.entities ?? {}
}

async function searchWikidataId(place: Place): Promise<string | null> {
  const url = `https://www.wikidata.org/w/api.php?${new URLSearchParams({
    action: 'wbsearchentities',
    search: place.name,
    language: 'en',
    type: 'item',
    limit: '6',
    format: 'json',
    origin: '*',
  })}`
  const json = await fetchJson(url, 15000) as { search?: Array<{ id?: string }> }
  const ids = (json.search ?? []).map((item) => item.id).filter((id): id is string => Boolean(id && /^Q\d+$/.test(id)))
  if (!ids.length) return null
  const entities = await fetchEntities(ids)
  let best: { id: string; km: number } | null = null
  for (const id of ids) {
    const entity = entities[id]
    const coord = entity?.claims?.P625?.[0]?.mainsnak?.datavalue?.value
    if (!coord || typeof coord !== 'object') continue
    const lat = (coord as { latitude?: unknown }).latitude
    const lon = (coord as { longitude?: unknown }).longitude
    if (typeof lat !== 'number' || typeof lon !== 'number') continue
    const km = haversine(place.lat, place.lon, lat, lon)
    if (km > 8) continue
    if (!best || km < best.km) best = { id, km }
  }
  return best?.id ?? null
}

function haversine(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (value: number) => (value * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))
}

function wikipediaUrl(entity: WikiEntity): string | undefined {
  const title = entity.sitelinks?.enwiki?.title
  if (!title) return undefined
  return `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`
}

export async function fetchPlaceDossier(place: Place): Promise<PlaceDossier | null> {
  const cacheId = place.wikidataId ?? place.id
  const cached = readDossierCache(cacheId)
  if (cached) return cached

  try {
    const wikidataId = place.wikidataId ?? await searchWikidataId(place)
    if (!wikidataId) return null
    const cachedByQid = readDossierCache(wikidataId)
    if (cachedByQid) {
      writeDossierCache({ ...cachedByQid, wikidataId })
      return cachedByQid
    }

    const entities = await fetchEntities([wikidataId])
    const entity = entities[wikidataId]
    if (!entity || entity.id === undefined && !entity.labels) return null

    const rangeId = claimEntityId(entity.claims?.P4552)
    let range: string | undefined
    if (rangeId) {
      const rangeEntities = await fetchEntities([rangeId])
      range = englishValues(rangeEntities[rangeId]?.labels)
    }

    const dossier: PlaceDossier = {
      wikidataId,
      aliases: englishAliases(entity),
      wikidataUrl: `https://www.wikidata.org/wiki/${wikidataId}`,
      ...(englishValues(entity.labels) ? { label: englishValues(entity.labels) } : {}),
      ...(englishValues(entity.descriptions) ? { description: englishValues(entity.descriptions) } : {}),
      ...(range ? { range } : {}),
      ...(claimAmount(entity.claims?.P2660) != null ? { prominence: claimAmount(entity.claims?.P2660) } : {}),
      ...(claimAmount(entity.claims?.P2044) != null ? { elevation: claimAmount(entity.claims?.P2044) } : {}),
      ...(wikipediaUrl(entity) ? { wikipediaUrl: wikipediaUrl(entity) } : {}),
    }
    writeDossierCache(dossier)
    if (cacheId !== wikidataId) {
      try {
        localStorage.setItem(dossierCacheKey(cacheId), JSON.stringify(dossier))
      } catch {
        // Cache is optional.
      }
    }
    return dossier
  } catch {
    return cached
  }
}

export function applyDossier(place: Place, dossier: PlaceDossier): Place {
  const aliases = [...new Set([
    ...(place.aliases ?? []),
    ...(dossier.label && dossier.label !== place.name ? [dossier.label] : []),
    ...dossier.aliases,
  ])]
  return {
    ...place,
    wikidataId: place.wikidataId ?? dossier.wikidataId,
    aliases,
    ...(dossier.description ? { description: dossier.description } : {}),
    ...(dossier.range ? { range: dossier.range, region: place.source === 'curated' ? place.region : dossier.range } : {}),
    ...(dossier.prominence != null ? { prominence: dossier.prominence } : {}),
    ...(place.elevation == null && dossier.elevation != null
      ? { elevation: dossier.elevation, elevationSource: 'source' as const }
      : {}),
  }
}
