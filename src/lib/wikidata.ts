import type { Place } from '../types'

interface SparqlBinding {
  item?: { value: string }
  itemLabel?: { value: string }
  coord?: { value: string }
  ele?: { value: string }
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

export async function fetchWikidataPeaks(countryCode: string): Promise<Place[]> {
  if (!/^[A-Z]{2}$/.test(countryCode)) return []

  const sparql = `SELECT ?item ?itemLabel ?coord ?ele WHERE {
  ?country wdt:P297 "${countryCode}".
  ?item wdt:P31 wd:Q8502;
        wdt:P17 ?country;
        wdt:P625 ?coord;
        wdt:P2044 ?ele.
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}
ORDER BY DESC(?ele)
LIMIT 40`

  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), 30000)
  try {
    const url = `https://query.wikidata.org/sparql?${new URLSearchParams({ query: sparql, format: 'json' })}`
    const response = await fetch(url, {
      headers: { Accept: 'application/sparql-results+json' },
      signal: controller.signal,
    })
    if (!response.ok) throw new Error(`Wikidata ${response.status}`)
    const json = (await response.json()) as { results?: { bindings?: SparqlBinding[] } }
    const places: Place[] = []
    const seen = new Set<string>()
    for (const row of json.results?.bindings ?? []) {
      const id = wikiId(row.item?.value)
      const name = row.itemLabel?.value
      const point = parsePoint(row.coord?.value)
      if (!id || !name || name === id || /^Q\d+$/.test(name) || !point || seen.has(id)) continue
      seen.add(id)
      const elevationRaw = row.ele?.value ? Number.parseFloat(row.ele.value) : NaN
      places.push({
        id: `wd-${id}`,
        name,
        lat: point.lat,
        lon: point.lon,
        elevation: Number.isFinite(elevationRaw) ? Math.round(elevationRaw) : null,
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
      })
    }
    return places.sort((a, b) => (b.elevation ?? -1) - (a.elevation ?? -1))
  } finally {
    window.clearTimeout(timer)
  }
}
