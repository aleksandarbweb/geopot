import type { WeatherSnapshot } from '../types'

const WEATHER_CACHE = 'geopot.weather.'

interface OpenMeteoResponse {
  latitude: number
  longitude: number
  elevation: number
  timezone: string
  current?: {
    time: string
    temperature_2m: number
    wind_speed_10m: number
    wind_gusts_10m: number
    precipitation_probability: number
    cloud_cover: number
    uv_index: number
    weather_code: number
  }
  hourly?: {
    time: string[]
    temperature_2m: number[]
    wind_speed_10m: number[]
    precipitation_probability: number[]
    weather_code: number[]
  }
  daily?: {
    time: string[]
    temperature_2m_max: number[]
    temperature_2m_min: number[]
    precipitation_probability_max: number[]
    wind_speed_10m_max: number[]
    uv_index_max: number[]
    weather_code: number[]
  }
}

export async function fetchElevation(lat: number, lon: number): Promise<number | null> {
  const values = await fetchElevations([{ lat, lon }])
  return values[0] ?? null
}

export async function fetchElevations(points: Array<{ lat: number; lon: number }>): Promise<Array<number | null>> {
  if (!points.length) return []
  const url = `https://api.open-meteo.com/v1/elevation?latitude=${points.map((point) => point.lat).join(',')}&longitude=${points.map((point) => point.lon).join(',')}`
  const response = await fetch(url)
  if (!response.ok) return points.map(() => null)
  const json = (await response.json()) as { elevation?: number[] }
  return points.map((_, index) => {
    const value = json.elevation?.[index]
    return typeof value === 'number' ? Math.round(value) : null
  })
}

function cacheId(lat: number, lon: number, elevation: number | null): string {
  return `${WEATHER_CACHE}${lat.toFixed(3)},${lon.toFixed(3)},${elevation ?? 'na'}`
}

export function readWeatherCache(lat: number, lon: number, elevation: number | null): WeatherSnapshot | null {
  try {
    const raw = localStorage.getItem(cacheId(lat, lon, elevation))
    return raw ? (JSON.parse(raw) as WeatherSnapshot) : null
  } catch {
    return null
  }
}

function writeWeatherCache(lat: number, lon: number, elevation: number | null, snapshot: WeatherSnapshot): void {
  try {
    localStorage.setItem(cacheId(lat, lon, elevation), JSON.stringify(snapshot))
  } catch {
    // optional
  }
}

export async function fetchWeather(lat: number, lon: number, elevation: number | null): Promise<WeatherSnapshot> {
  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    current: 'temperature_2m,wind_speed_10m,wind_gusts_10m,precipitation_probability,cloud_cover,uv_index,weather_code',
    hourly: 'temperature_2m,wind_speed_10m,precipitation_probability,weather_code',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,uv_index_max,precipitation_probability_max,wind_speed_10m_max',
    timezone: 'auto',
    forecast_days: '3',
    forecast_hours: '24',
  })
  if (elevation != null) params.set('elevation', String(elevation))

  const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params.toString()}`)
  if (!response.ok) throw new Error('Weather service did not respond.')
  const json = (await response.json()) as OpenMeteoResponse
  if (!json.current || !json.hourly || !json.daily) throw new Error('Weather data was incomplete.')

  const snapshot: WeatherSnapshot = {
    latitude: json.latitude,
    longitude: json.longitude,
    elevation: json.elevation,
    timezone: json.timezone,
    current: {
      time: json.current.time,
      temperature: json.current.temperature_2m,
      windSpeed: json.current.wind_speed_10m,
      windGusts: json.current.wind_gusts_10m,
      precipitationProbability: json.current.precipitation_probability,
      cloudCover: json.current.cloud_cover,
      uvIndex: json.current.uv_index,
      weatherCode: json.current.weather_code,
    },
    hourly: json.hourly.time.slice(0, 24).map((time, index) => ({
      time,
      temperature: json.hourly!.temperature_2m[index],
      windSpeed: json.hourly!.wind_speed_10m[index],
      precipitationProbability: json.hourly!.precipitation_probability[index],
      weatherCode: json.hourly!.weather_code[index],
    })),
    daily: json.daily.time.map((date, index) => ({
      date,
      tempMax: json.daily!.temperature_2m_max[index],
      tempMin: json.daily!.temperature_2m_min[index],
      precipProbMax: json.daily!.precipitation_probability_max[index],
      windMax: json.daily!.wind_speed_10m_max[index],
      uvMax: json.daily!.uv_index_max[index],
      weatherCode: json.daily!.weather_code[index],
    })),
  }
  writeWeatherCache(lat, lon, elevation, snapshot)
  return snapshot
}

export function weatherLabel(code: number): string {
  if (code === 0) return 'Clear'
  if (code <= 3) return 'Partly cloudy'
  if (code <= 48) return 'Fog'
  if (code <= 57) return 'Drizzle'
  if (code <= 67) return 'Rain'
  if (code <= 77) return 'Snow'
  if (code <= 82) return 'Showers'
  if (code <= 86) return 'Snow showers'
  if (code >= 95) return 'Thunderstorm'
  return 'Changeable'
}
