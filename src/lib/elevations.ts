import type { Place } from '../types'
import { fetchElevations } from './weather'

export async function fillMissingElevations(places: Place[]): Promise<Place[]> {
  const missing = places
    .map((place, index) => ({ place, index }))
    .filter(({ place }) => place.elevation == null)
  if (!missing.length) return places

  const next = places.map((place) => ({ ...place }))
  for (let offset = 0; offset < missing.length; offset += 80) {
    const batch = missing.slice(offset, offset + 80)
    try {
      const values = await fetchElevations(batch.map(({ place }) => ({ lat: place.lat, lon: place.lon })))
      batch.forEach(({ index }, batchIndex) => {
        const elevation = values[batchIndex]
        if (elevation == null || next[index].elevation != null) return
        next[index] = { ...next[index], elevation, elevationSource: 'dem' }
      })
    } catch {
      // Keep source elevations; missing values stay empty.
    }
  }
  return next
}
