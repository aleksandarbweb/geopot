import type { Place } from '../types'

export function foldSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
}

export function searchIncludes(haystack: string, needle: string): boolean {
  const query = foldSearch(needle.trim())
  if (!query) return true
  return foldSearch(haystack).includes(query)
}

export function placeMatchesSearch(place: Place, query: string, countryName?: string): boolean {
  const trimmed = query.trim()
  if (!trimmed) return true
  const fields = [
    place.name,
    place.region,
    place.countryCode,
    countryName ?? '',
    place.range ?? '',
    ...(place.aliases ?? []),
  ]
  return fields.some((field) => searchIncludes(field, trimmed))
}
