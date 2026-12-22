import { distanceKm } from './geo'
import { prefersReducedMotion } from './motion'

export interface CameraTarget {
  lat: number
  lon: number
  altitude: number
}

export interface CountryBBox {
  south: number
  west: number
  north: number
  east: number
}

export const PEAK_ALTITUDE = 0.15
export const LOCATION_ALTITUDE = 0.28
export const DEFAULT_ALTITUDE = 0.2

export function bboxCenter(bbox: CountryBBox): { lat: number; lon: number } {
  return {
    lat: (bbox.south + bbox.north) / 2,
    lon: (bbox.west + bbox.east) / 2,
  }
}

export function altitudeForCountry(bbox: CountryBBox): number {
  const latSpan = Math.max(0.35, bbox.north - bbox.south)
  const lonSpan = Math.max(0.35, bbox.east - bbox.west)
  const midLat = ((bbox.south + bbox.north) / 2) * (Math.PI / 180)
  const lonAdjusted = lonSpan * Math.max(0.25, Math.cos(midLat))
  const span = Math.max(latSpan, lonAdjusted)
  return Math.min(2.2, Math.max(0.16, span * 0.09))
}

export function frameCountry(bbox: CountryBBox): CameraTarget {
  const center = bboxCenter(bbox)
  return { lat: center.lat, lon: center.lon, altitude: altitudeForCountry(bbox) }
}

export function framePeak(place: { lat: number; lon: number }): CameraTarget {
  return { lat: place.lat, lon: place.lon, altitude: PEAK_ALTITUDE }
}

export function frameLocation(coords: { lat: number; lon: number }): CameraTarget {
  return { lat: coords.lat, lon: coords.lon, altitude: LOCATION_ALTITUDE }
}

export function flyDurationMs(from: CameraTarget | null, to: CameraTarget): number {
  if (prefersReducedMotion()) return 0
  if (!from) return 800
  const km = distanceKm({ lat: from.lat, lon: from.lon }, { lat: to.lat, lon: to.lon })
  const altitudeDelta = Math.abs(from.altitude - to.altitude) * 700
  return Math.round(Math.min(1400, Math.max(420, 360 + km * 0.11 + altitudeDelta)))
}
