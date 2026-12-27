import type { Place, PlaceKind } from '../types'
import { distanceKm } from './geo'
import { placeMatchesSearch } from './search'

export const NOTABLE_PEAK_LIMIT = 16
export const STORED_PLACE_LIMIT = 40
const MASSIF_CLUSTER_KM = 1.7

const PEAK_KINDS: PlaceKind[] = ['peak', 'summit']

export function isPeakLike(place: Place): boolean {
  return PEAK_KINDS.includes(place.kind)
}

export function rockLabel(place: Place): string | null {
  return place.geology.rock === 'Unknown' ? null : place.geology.rock
}

export function placeSubtitle(place: Place): string {
  const parts = [
    place.range || (place.source === 'curated' ? place.region : ''),
    place.kind === 'peak' || place.kind === 'summit' ? null : place.kind,
    rockLabel(place),
    place.source === 'curated' ? place.difficulty : null,
  ].filter((part): part is string => Boolean(part && part !== 'Unrated'))
  return parts.join(' · ')
}

function namedPlace(place: Place): boolean {
  const name = place.name.trim()
  return Boolean(name) && !/^Q\d+$/.test(name) && !/^node\/\d+$/i.test(name)
}

function clusterMassifPeaks(peaks: Place[]): Place[] {
  const kept: Place[] = []
  for (const peak of peaks) {
    if (kept.some((other) => distanceKm(other, peak) < MASSIF_CLUSTER_KM)) continue
    kept.push(peak)
  }
  return kept
}

export function rankPlaces(places: Place[]): Place[] {
  const usable = places.filter(namedPlace)
  const peaks = usable.filter(isPeakLike)
  const withElevation = peaks
    .filter((place) => place.elevation != null)
    .sort((a, b) => (b.elevation ?? -1) - (a.elevation ?? -1) || a.name.localeCompare(b.name))
  const withoutElevation = peaks
    .filter((place) => place.elevation == null)
    .sort((a, b) => a.name.localeCompare(b.name))
  const rest = usable
    .filter((place) => !isPeakLike(place))
    .sort((a, b) => (b.elevation ?? -1) - (a.elevation ?? -1) || a.name.localeCompare(b.name))
  return [...withElevation, ...withoutElevation, ...rest]
}

export function notablePlaces(places: Place[]): Place[] {
  const ranked = rankPlaces(places)
  const peaks = clusterMassifPeaks(ranked.filter(isPeakLike))
  const withElevation = peaks.filter((place) => place.elevation != null)
  if (withElevation.length >= 8) return withElevation
  return peaks.length ? peaks : ranked
}

export function capStoredPlaces(places: Place[]): Place[] {
  const ranked = rankPlaces(places)
  const peaks = ranked.filter(isPeakLike).slice(0, 28)
  const viewpoints = ranked.filter((place) => place.kind === 'viewpoint').slice(0, 6)
  const huts = ranked.filter((place) => place.kind === 'hut').slice(0, 6)
  const curatedRest = ranked.filter((place) => place.source === 'curated' && !isPeakLike(place))
  const seen = new Set<string>()
  return [...peaks, ...curatedRest, ...viewpoints, ...huts].filter((place) => {
    if (seen.has(place.id)) return false
    seen.add(place.id)
    return true
  }).slice(0, Math.max(STORED_PLACE_LIMIT, curatedRest.length + peaks.length))
}

export function filterPlaces(
  places: Place[],
  options: {
    countryCode: string
    query: string
    countryName: string
    kind: string
    difficulty: string
    rock: string
  },
): Place[] {
  return places.filter((place) => {
    const countryOk = place.countryCode === options.countryCode
    const difficultyOk = options.difficulty === 'All' || place.difficulty === options.difficulty
    const kindOk = options.kind === 'All' || place.kind === options.kind
    const rockOk = options.rock === 'All' || place.geology.rock === options.rock
    const queryOk = placeMatchesSearch(place, options.query, options.countryName)
    return countryOk && difficultyOk && kindOk && rockOk && queryOk
  })
}

export function visibleAtlasPlaces(
  places: Place[],
  options: { query: string; showAll: boolean; kind: string },
): Place[] {
  const ranked = options.query.trim() || options.showAll || options.kind !== 'All'
    ? rankPlaces(places)
    : notablePlaces(places)
  if (options.query.trim() || options.showAll || options.kind !== 'All') return ranked
  const peaks = ranked.filter(isPeakLike)
  const extra = rankPlaces(places).filter((place) => place.source === 'curated' && !isPeakLike(place))
  return [...peaks.slice(0, NOTABLE_PEAK_LIMIT), ...extra]
}
