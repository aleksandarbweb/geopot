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

export const PEAK_ALTITUDE = 0.22
export const LOCATION_ALTITUDE = 0.55
export const COUNTRY_ALTITUDE = 0.95
export const WORLD_ALTITUDE = 2.85
export const DEFAULT_ALTITUDE = WORLD_ALTITUDE

export function worldAltitude(width: number, height: number): number {
  const portrait = height >= width
  const limbPx = portrait ? width * 0.56 : height * 0.43
  const k = (limbPx / (Math.max(height, 1) / 2)) * Math.tan(25 * Math.PI / 180)
  const altitude = 1 / Math.sin(Math.atan(k)) - 1
  return Math.min(3.6, Math.max(1.55, altitude))
}

export function worldCamera(size?: { width: number; height: number }): CameraTarget {
  const width = size?.width ?? (typeof window !== 'undefined' ? window.innerWidth : 390)
  const height = size?.height ?? (typeof window !== 'undefined' ? window.innerHeight : 844)
  return { lat: 28, lon: 14, altitude: worldAltitude(width, height) }
}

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
  return Math.min(2.15, Math.max(1.28, span * 0.2))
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
  return Math.round(Math.min(1800, Math.max(520, 420 + km * 0.12 + altitudeDelta)))
}
