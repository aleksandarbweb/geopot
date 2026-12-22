import { FIELD_GUIDE, ROCK_GUIDE_LINKS, type GuideEntry } from '../data/fieldGuide'
import { SLOVENIA_PLACES } from '../data/slovenia'
import type { AppStore, CountryMark, CountryOption, HikeLogEntry, Place, RockType } from '../types'

export const CURATED_ROCKS: Array<Exclude<RockType, 'Unknown'>> = [
  'Limestone',
  'Dolomite',
  'Flysch',
  'Karst',
  'Igneous/Metamorphic',
]

export interface SurveyStamp {
  placeId: string
  name: string
  countryCode: string
  countryName: string
  date: string
  elevation: number | null
  rock: Exclude<RockType, 'Unknown'> | null
  guideIds: string[]
}

export interface CountrySheet {
  code: string
  name: string
  mark: CountryMark
}

export interface LithologySlot {
  rock: Exclude<RockType, 'Unknown'>
  count: number
  guideIds: string[]
}

function countryNameOf(code: string, options: CountryOption[]): string {
  return options.find((item) => item.code === code)?.name ?? (code === 'SI' ? 'Slovenia' : code)
}

function curatedPlace(placeId: string): Place | undefined {
  return SLOVENIA_PLACES.find((place) => place.id === placeId)
}

export function curatedRockForHike(hike: HikeLogEntry): Exclude<RockType, 'Unknown'> | null {
  const curated = curatedPlace(hike.placeId)
  if (curated && curated.geology.rock !== 'Unknown') return curated.geology.rock
  if (hike.source === 'curated' && hike.rock && hike.rock !== 'Unknown') return hike.rock
  return null
}

export function stampElevation(hike: HikeLogEntry, places: Place[]): number | null {
  if (typeof hike.elevation === 'number') return hike.elevation
  const live = places.find((place) => place.id === hike.placeId)
  if (live?.elevation != null) return live.elevation
  return curatedPlace(hike.placeId)?.elevation ?? null
}

export function formatStampDate(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

export function completedStamps(store: AppStore, options: CountryOption[], places: Place[]): SurveyStamp[] {
  return Object.values(store.hikes)
    .filter((hike) => hike.mark === 'completed')
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .map((hike) => {
      const rock = curatedRockForHike(hike)
      return {
        placeId: hike.placeId,
        name: hike.name,
        countryCode: hike.countryCode,
        countryName: countryNameOf(hike.countryCode, options),
        date: formatStampDate(hike.updatedAt),
        elevation: stampElevation(hike, places),
        rock,
        guideIds: rock ? ROCK_GUIDE_LINKS[rock] : [],
      }
    })
}

export function countrySheets(store: AppStore, options: CountryOption[]): CountrySheet[] {
  return Object.entries(store.countries)
    .map(([code, mark]) => ({
      code,
      name: countryNameOf(code, options),
      mark,
    }))
    .sort((a, b) => a.name.localeCompare(b.name))
}

export function lithologyCabinet(store: AppStore): LithologySlot[] {
  const counts = new Map<Exclude<RockType, 'Unknown'>, number>()
  for (const rock of CURATED_ROCKS) counts.set(rock, 0)
  for (const hike of Object.values(store.hikes)) {
    if (hike.mark !== 'completed') continue
    const rock = curatedRockForHike(hike)
    if (!rock) continue
    counts.set(rock, (counts.get(rock) ?? 0) + 1)
  }
  return CURATED_ROCKS.map((rock) => ({
    rock,
    count: counts.get(rock) ?? 0,
    guideIds: ROCK_GUIDE_LINKS[rock],
  }))
}

export function guideEntryById(id: string): GuideEntry | undefined {
  return FIELD_GUIDE.find((entry) => entry.id === id)
}

export function completedPlaceIds(store: AppStore): Set<string> {
  return new Set(
    Object.values(store.hikes)
      .filter((hike) => hike.mark === 'completed')
      .map((hike) => hike.placeId),
  )
}
