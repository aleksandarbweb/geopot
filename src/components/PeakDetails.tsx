import type { CountryMark, HikeMark, Place } from '../types'
import { ARSO_MOUNTAIN_URL, MAPZS_URL, TRAIL_STATUS_URL } from '../data/slovenia'

interface PeakDetailsProps {
  place: Place
  hikeMark?: HikeMark
  countryMark?: CountryMark
  onHikeMark: (mark: HikeMark) => void
  onOpenWeather: () => void
}

export function PeakDetails({ place, hikeMark, countryMark, onHikeMark, onOpenWeather }: PeakDetailsProps) {
  return (
    <div>
      <h2>{place.name}</h2>
      <p className="muted">
        {place.region} · {place.kind}
        {countryMark === 'visited' ? ' · country visited' : ''}
      </p>
      <div className="meta-grid">
        <div className="metric"><b>{place.elevation != null ? `${place.elevation} m` : '—'}</b><span>Elevation</span></div>
        <div className="metric"><b>{place.distanceKm != null ? `${place.distanceKm} km` : '—'}</b><span>Typical distance</span></div>
        <div className="metric"><b>{place.difficulty}</b><span>Difficulty</span></div>
        <div className="metric"><b>{place.geology.rock}</b><span>Rock</span></div>
      </div>
      <div className="card" style={{ marginTop: 12, padding: 12 }}>
        <h2>Geology</h2>
        <p className="muted">{place.geology.era}</p>
        <p>{place.geology.notes}</p>
      </div>
      <div className="row" style={{ marginTop: 12 }}>
        <button className="solid-btn" type="button" onClick={onOpenWeather}>Summit weather</button>
        <button className="chip" type="button" aria-pressed={hikeMark === 'completed'} onClick={() => onHikeMark('completed')}>Completed</button>
        <button className="chip" type="button" aria-pressed={hikeMark === 'wishlist'} onClick={() => onHikeMark('wishlist')}>Wishlist</button>
      </div>
      {place.countryCode === 'SI' && (
        <p className="faint" style={{ marginTop: 12 }}>
          Live trail status: <a href={TRAIL_STATUS_URL} target="_blank" rel="noreferrer">stanje-poti.pzs.si</a>
          {' · '}
          <a href={MAPZS_URL} target="_blank" rel="noreferrer">maPZS</a>
          {' · '}
          <a href={ARSO_MOUNTAIN_URL} target="_blank" rel="noreferrer">ARSO mountain bulletin</a>
        </p>
      )}
    </div>
  )
}
