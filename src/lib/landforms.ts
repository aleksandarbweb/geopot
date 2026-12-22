import type { LandformKind, NearbyLandform, Place } from '../types'
import { distanceKm } from './geo'
import { queryOverpass } from './overpass'

const CACHE_PREFIX = 'geopot.landforms.'
const RADIUS_M = 4500
const inflight = new Map<string, Promise<NearbyLandform[]>>()

function cacheKey(lat: number, lon: number): string {
  return `${CACHE_PREFIX}${lat.toFixed(3)},${lon.toFixed(3)}`
}

export function readLandformCache(lat: number, lon: number): NearbyLandform[] | null {
  try {
    const raw = localStorage.getItem(cacheKey(lat, lon))
    if (!raw) return null
    const parsed = JSON.parse(raw) as NearbyLandform[]
    return Array.isArray(parsed) ? parsed : null
  } catch {
    return null
  }
}

function writeLandformCache(lat: number, lon: number, landforms: NearbyLandform[]): void {
  try {
    localStorage.setItem(cacheKey(lat, lon), JSON.stringify(landforms))
  } catch {
    // Cache is optional.
  }
}

function kindOf(tags: Record<string, string> | undefined): LandformKind | null {
  const natural = tags?.natural
  if (natural === 'cave_entrance' || natural === 'cave') return 'cave'
  if (natural === 'cliff') return 'cliff'
  if (natural === 'sinkhole') return 'sinkhole'
  if (natural === 'glacier') return 'glacier'
  if (natural === 'ridge') return 'ridge'
  if (natural === 'spring') return 'spring'
  return null
}

function queryFor(lat: number, lon: number): string {
  const around = `(around:${RADIUS_M},${lat},${lon})`
  return `[out:json][timeout:25];
(
  node["natural"~"^(cave_entrance|cave|cliff|sinkhole|spring)$"]["name"]${around};
  way["natural"~"^(cliff|sinkhole|glacier|ridge|cave_entrance)$"]["name"]${around};
);
out center 24;`
}

export async function fetchNearbyLandforms(place: Place): Promise<NearbyLandform[]> {
  const cached = readLandformCache(place.lat, place.lon)
  if (cached?.length) return cached
  const key = cacheKey(place.lat, place.lon)
  const pending = inflight.get(key)
  if (pending) return pending
  const task = (async () => {
    try {
      const elements = await queryOverpass(queryFor(place.lat, place.lon))
      const seen = new Set<string>()
      const landforms: NearbyLandform[] = []
      for (const element of elements) {
        const name = element.tags?.name?.trim()
        const kind = kindOf(element.tags)
        const lat = element.lat ?? element.center?.lat
        const lon = element.lon ?? element.center?.lon
        if (!name || !kind || lat == null || lon == null) continue
        const seenKey = `${kind}:${name.toLowerCase()}`
        if (seen.has(seenKey)) continue
        seen.add(seenKey)
        landforms.push({
          name,
          kind,
          distanceKm: Math.round(distanceKm(place, { lat, lon }) * 10) / 10,
        })
      }
      landforms.sort((a, b) => a.distanceKm - b.distanceKm)
      const nearest = landforms.slice(0, 8)
      if (nearest.length) writeLandformCache(place.lat, place.lon, nearest)
      return nearest
    } catch {
      return []
    } finally {
      inflight.delete(key)
    }
  })()
  inflight.set(key, task)
  return task
}
