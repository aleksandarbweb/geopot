import type { Place } from '../types'
import { distanceKm } from './geo'
import { foldSearch } from './search'

const MERGE_KM = 1.5

function uniqueNames(values: string[]): string[] {
  const seen = new Set<string>()
  const names: string[] = []
  for (const value of values) {
    const trimmed = value.trim()
    if (!trimmed) continue
    const key = foldSearch(trimmed)
    if (seen.has(key)) continue
    seen.add(key)
    names.push(trimmed)
  }
  return names
}

function foldedNames(place: Place): Set<string> {
  return new Set([place.name, ...(place.aliases ?? [])].map(foldSearch).filter(Boolean))
}

function sameFoldedName(left: Place, right: Place): boolean {
  const names = foldedNames(left)
  return [...foldedNames(right)].some((name) => names.has(name))
}

function mergeOne(osm: Place, wiki: Place): Place {
  const aliases = uniqueNames([
    ...(osm.aliases ?? []),
    wiki.name,
    ...(wiki.aliases ?? []),
  ]).filter((name) => foldSearch(name) !== foldSearch(osm.name))
  const elevation = osm.elevation ?? wiki.elevation
  const range = osm.range ?? wiki.range
  return {
    ...osm,
    wikidataId: osm.wikidataId ?? wiki.wikidataId,
    elevation,
    ...(elevation != null ? { elevationSource: 'source' as const } : {}),
    ...(aliases.length ? { aliases } : {}),
    ...(osm.description || wiki.description ? { description: osm.description ?? wiki.description } : {}),
    ...(osm.prominence != null || wiki.prominence != null
      ? { prominence: osm.prominence ?? wiki.prominence }
      : {}),
    ...(range ? { range, region: range } : {}),
  }
}

export function mergeOsmAndWikidata(osmPlaces: Place[], wikiPlaces: Place[]): Place[] {
  const usedWiki = new Set<string>()
  const merged = osmPlaces.map((osm) => {
    const byId = osm.wikidataId
      ? wikiPlaces.find((wiki) => wiki.wikidataId === osm.wikidataId && !usedWiki.has(wiki.id))
      : undefined
    const match = byId ?? wikiPlaces.find((wiki) => (
      !usedWiki.has(wiki.id)
      && sameFoldedName(osm, wiki)
      && distanceKm(osm, wiki) <= MERGE_KM
    ))
    if (!match) return osm
    usedWiki.add(match.id)
    return mergeOne(osm, match)
  })

  for (const wiki of wikiPlaces) {
    if (usedWiki.has(wiki.id)) continue
    if (wiki.wikidataId && merged.some((place) => place.wikidataId === wiki.wikidataId)) continue
    merged.push(wiki)
  }
  const seen = new Set<string>()
  return merged.filter((place) => {
    if (seen.has(place.id)) return false
    seen.add(place.id)
    return true
  })
}

export function sourceStatus(osmCount: number, wikiCount: number): string | null {
  if (osmCount && wikiCount) return 'Places from OpenStreetMap and Wikidata.'
  if (wikiCount && !osmCount) return 'Showing Wikidata mountains. OpenStreetMap lookup is busy or slower right now.'
  if (osmCount && !wikiCount) return 'Places from OpenStreetMap. Wikidata mountains did not load this time.'
  return null
}
