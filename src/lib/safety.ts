import type { WeatherSnapshot } from '../types'

export interface SafetyReadout {
  level: 'good' | 'caution' | 'danger'
  title: string
  detail: string
}

export function hikingSafety(weather: WeatherSnapshot): SafetyReadout {
  const { windSpeed, windGusts, precipitationProbability, temperature, weatherCode } = weather.current
  const storm = weatherCode >= 95 || precipitationProbability >= 60
  const ridgeWind = windSpeed >= 40 || windGusts >= 60
  const cold = temperature <= 0

  if (storm && ridgeWind) {
    return {
      level: 'danger',
      title: 'Storm risk and strong ridge winds',
      detail: 'High precipitation chance or thunder, plus strong wind. Exposed ridges are a poor choice.',
    }
  }
  if (storm) {
    return {
      level: 'danger',
      title: 'Storm risk',
      detail: 'Precipitation probability is high or thunder is in the forecast. Prefer valley routes or wait.',
    }
  }
  if (ridgeWind) {
    return {
      level: 'caution',
      title: 'Strong ridge winds',
      detail: 'Wind or gusts are high for exposed terrain. Keep to sheltered paths if you go out.',
    }
  }
  if (cold) {
    return {
      level: 'caution',
      title: 'Freezing summit air',
      detail: 'Temperature is at or below 0°C. Ice, wind chill, and short daylight matter more than the valley forecast.',
    }
  }
  return {
    level: 'good',
    title: 'Good conditions',
    detail: 'Wind, precipitation, and temperature look reasonable for a careful mountain day. Check the official bulletin before you start.',
  }
}
