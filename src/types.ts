export type ViewId = 'globe' | 'weather' | 'field'
export type Difficulty = 'Easy' | 'Moderate' | 'Hard' | 'Unrated'
export type RockType = 'Limestone' | 'Dolomite' | 'Flysch' | 'Karst' | 'Igneous/Metamorphic' | 'Unknown'
export type PlaceKind = 'summit' | 'plateau' | 'valley' | 'gorge' | 'karst' | 'peak' | 'viewpoint' | 'hut'
export type CountryMark = 'visited' | 'wishlist'
export type HikeMark = 'completed' | 'wishlist'
export type ElevationSource = 'source' | 'dem'
export type LocationPrompt = 'unset' | 'granted' | 'stayed'
export type LandformKind = 'cave' | 'cliff' | 'sinkhole' | 'glacier' | 'ridge' | 'spring'
export type PlaceSort = 'elevation' | 'name' | 'nearby'

export interface GeologyCard {
  rock: RockType
  era: string
  notes: string
}

export interface NearbyLandform {
  name: string
  kind: LandformKind
  distanceKm: number
}

export interface Place {
  id: string
  name: string
  lat: number
  lon: number
  elevation: number | null
  distanceKm: number | null
  difficulty: Difficulty
  region: string
  kind: PlaceKind
  countryCode: string
  geology: GeologyCard
  source: 'curated' | 'osm' | 'wikidata'
  wikidataId?: string
  osmId?: string
  aliases?: string[]
  description?: string
  prominence?: number
  range?: string
  elevationSource?: ElevationSource
  nearbyLandforms?: NearbyLandform[]
}

export interface CountryFeature {
  type: 'Feature'
  properties: Record<string, string | number | null>
  geometry: {
    type: 'Polygon' | 'MultiPolygon'
    coordinates: number[][][] | number[][][][]
  }
}

export interface CountryCollection {
  type: 'FeatureCollection'
  features: CountryFeature[]
}

export interface CountryOption {
  code: string
  name: string
  lat: number
  lon: number
}

export interface WeatherSnapshot {
  latitude: number
  longitude: number
  elevation: number
  timezone: string
  current: {
    time: string
    temperature: number
    windSpeed: number
    windGusts: number
    precipitationProbability: number
    cloudCover: number
    uvIndex: number
    weatherCode: number
  }
  hourly: Array<{
    time: string
    temperature: number
    windSpeed: number
    precipitationProbability: number
    weatherCode: number
  }>
  daily: Array<{
    date: string
    tempMax: number
    tempMin: number
    precipProbMax: number
    windMax: number
    uvMax: number
    weatherCode: number
  }>
}

export interface HikeLogEntry {
  placeId: string
  name: string
  countryCode: string
  mark: HikeMark
  note: string
  updatedAt: string
  elevation?: number | null
  source?: Place['source']
  rock?: RockType
}

export interface AppStore {
  version: 3
  selectedCountry: string
  countries: Record<string, CountryMark>
  hikes: Record<string, HikeLogEntry>
  lastLocation: { lat: number; lon: number } | null
  locationPrompt: LocationPrompt
  countryNotes: Record<string, string>
  journalNote: string
}
