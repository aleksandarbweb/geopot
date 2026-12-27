import type { CountryCollection, CountryFeature, CountryOption } from '../types'

const A3_TO_A2: Record<string, string> = {
  FRA: 'FR',
  NOR: 'NO',
}

const COUNTRY_CODE_ALIASES: Record<string, string> = {
  XK: 'RS',
  KV: 'RS',
  KO: 'RS',
}

export function canonicalCountryCode(code: string): string {
  return COUNTRY_CODE_ALIASES[code] ?? code
}

export function distanceKm(
  from: { lat: number; lon: number },
  to: { lat: number; lon: number },
): number {
  const toRad = (value: number) => (value * Math.PI) / 180
  const dLat = toRad(to.lat - from.lat)
  const dLon = toRad(to.lon - from.lon)
  const lat1 = toRad(from.lat)
  const lat2 = toRad(to.lat)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))
}

export function countryCodeOf(feature: CountryFeature): string | null {
  const props = feature.properties
  const candidates = [props.ISO_A2, props.WB_A2, props.ISO_A2_EH]
  for (const value of candidates) {
    if (typeof value === 'string' && value !== '-99' && value.length === 2) return canonicalCountryCode(value)
  }
  const a3 = props.ADM0_A3
  if (typeof a3 === 'string' && A3_TO_A2[a3]) return A3_TO_A2[a3]
  if (props.ADMIN === 'Kosovo' || props.NAME === 'Kosovo' || a3 === 'KOS') return 'RS'
  return null
}

export function countryNameOf(feature: CountryFeature): string {
  const name = feature.properties.NAME
  if (typeof name === 'string' && name) return name
  const admin = feature.properties.ADMIN
  return typeof admin === 'string' ? admin : 'Unknown'
}

function ringContains(lon: number, lat: number, ring: number[][]): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0]
    const yi = ring[i][1]
    const xj = ring[j][0]
    const yj = ring[j][1]
    const intersect = yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi + 0.0) + xi
    if (intersect) inside = !inside
  }
  return inside
}

function polygonContains(lon: number, lat: number, polygon: number[][][]): boolean {
  if (!polygon.length || !ringContains(lon, lat, polygon[0])) return false
  for (let i = 1; i < polygon.length; i++) {
    if (ringContains(lon, lat, polygon[i])) return false
  }
  return true
}

export function featureContains(feature: CountryFeature, lon: number, lat: number): boolean {
  const { geometry } = feature
  if (geometry.type === 'Polygon') {
    return polygonContains(lon, lat, geometry.coordinates as number[][][])
  }
  return (geometry.coordinates as number[][][][]).some((polygon) => polygonContains(lon, lat, polygon))
}

export function findCountryAt(collection: CountryCollection, lon: number, lat: number): CountryFeature | null {
  return collection.features.find((feature) => featureContains(feature, lon, lat)) ?? null
}

function centroidOf(feature: CountryFeature): { lat: number; lon: number } {
  const coords: number[][] = []
  const pushRing = (ring: number[][]) => {
    for (const point of ring) coords.push(point)
  }
  if (feature.geometry.type === 'Polygon') {
    pushRing((feature.geometry.coordinates as number[][][])[0] ?? [])
  } else {
    for (const polygon of feature.geometry.coordinates as number[][][][]) {
      pushRing(polygon[0] ?? [])
    }
  }
  if (!coords.length) return { lat: 0, lon: 0 }
  const lon = coords.reduce((sum, point) => sum + point[0], 0) / coords.length
  const lat = coords.reduce((sum, point) => sum + point[1], 0) / coords.length
  return { lat, lon }
}

export function featureBBox(feature: CountryFeature): { south: number; west: number; north: number; east: number } {
  let south = 90
  let north = -90
  let west = 180
  let east = -180
  const visit = (lon: number, lat: number) => {
    south = Math.min(south, lat)
    north = Math.max(north, lat)
    west = Math.min(west, lon)
    east = Math.max(east, lon)
  }
  const walk = (coords: unknown): void => {
    if (!Array.isArray(coords) || coords.length === 0) return
    if (typeof coords[0] === 'number' && typeof coords[1] === 'number') {
      visit(coords[0], coords[1])
      return
    }
    for (const child of coords) walk(child)
  }
  walk(feature.geometry.coordinates)
  return { south, west, north, east }
}

export function toCountryOptions(collection: CountryCollection): CountryOption[] {
  return collection.features
    .map((feature) => {
      const code = countryCodeOf(feature)
      if (!code) return null
      const center = centroidOf(feature)
      return { code: canonicalCountryCode(code), name: countryNameOf(feature), lat: center.lat, lon: center.lon }
    })
    .filter((item): item is CountryOption => item !== null)
    .sort((a, b) => a.name.localeCompare(b.name))
}

function polygonsOf(feature: CountryFeature): number[][][][] {
  if (feature.geometry.type === 'Polygon') {
    return [feature.geometry.coordinates as number[][][]]
  }
  return feature.geometry.coordinates as number[][][][]
}

function mergeKosovoIntoSerbia(collection: CountryCollection): CountryCollection {
  const serbia = collection.features.find((feature) => (
    feature.properties.ISO_A2 === 'RS' || feature.properties.ADM0_A3 === 'SRB' || feature.properties.ADMIN === 'Republic of Serbia'
  ))
  const kosovo = collection.features.find((feature) => (
    feature.properties.ADMIN === 'Kosovo'
    || feature.properties.NAME === 'Kosovo'
    || feature.properties.ADM0_A3 === 'KOS'
    || feature.properties.ISO_A2 === 'XK'
  ))
  if (!serbia || !kosovo) return collection

  const merged: CountryFeature = {
    ...serbia,
    properties: {
      ...serbia.properties,
      ADMIN: 'Serbia',
      NAME: 'Serbia',
      NAME_LONG: 'Serbia',
      ISO_A2: 'RS',
    },
    geometry: {
      type: 'MultiPolygon',
      coordinates: [...polygonsOf(serbia), ...polygonsOf(kosovo)],
    },
  }

  return {
    type: 'FeatureCollection',
    features: collection.features.flatMap((feature) => {
      if (feature === kosovo) return []
      if (feature === serbia) return [merged]
      return [feature]
    }),
  }
}

export async function loadCountries(): Promise<CountryCollection> {
  const response = await fetch('/data/ne_110m_admin_0_countries.geojson')
  if (!response.ok) throw new Error('Could not load country outlines.')
  return mergeKosovoIntoSerbia((await response.json()) as CountryCollection)
}

export function requestLocation(): Promise<{ lat: number; lon: number }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Location is not available in this browser.'))
      return
    }
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({ lat: position.coords.latitude, lon: position.coords.longitude }),
      (error) => {
        if (error.code === 1) reject(new Error('Location permission was denied.'))
        else if (error.code === 3) reject(new Error('Location request timed out.'))
        else reject(new Error('Current location is unavailable.'))
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 },
    )
  })
}
