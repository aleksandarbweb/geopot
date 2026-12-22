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
    <div className="peak-details">
      <h2>{place.name}</h2>
      <p className="peak-meta">
        {place.region}
        {' · '}
        {place.kind}
        {countryMark === 'visited' ? ' · Country visited' : ''}
      </p>
      <dl className="peak-stats">
        <div>
          <dt>Elevation</dt>
          <dd>{place.elevation != null ? `${place.elevation} m` : '—'}</dd>
        </div>
        <div>
          <dt>Distance</dt>
          <dd>{place.distanceKm != null ? `${place.distanceKm} km` : '—'}</dd>
        </div>
        <div>
          <dt>Difficulty</dt>
          <dd>{place.difficulty}</dd>
        </div>
        <div>
          <dt>Rock</dt>
          <dd>{place.geology.rock}</dd>
        </div>
      </dl>
      <section className="geology-block">
        <h3>Geology</h3>
        <p className="era">{place.geology.era}</p>
        <p>{place.geology.notes}</p>
      </section>
      <div className="peak-actions">
        <button className="solid-btn" type="button" onClick={onOpenWeather}>Summit weather</button>
        <button className="chip" type="button" aria-pressed={hikeMark === 'completed'} onClick={() => onHikeMark('completed')}>Completed</button>
        <button className="chip" type="button" aria-pressed={hikeMark === 'wishlist'} onClick={() => onHikeMark('wishlist')}>Wishlist</button>
      </div>
      {place.countryCode === 'SI' && (
        <p className="faint trail-links">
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
