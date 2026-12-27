import type { CountryMark, HikeMark, Place } from '../types'
import { ARSO_MOUNTAIN_URL, MAPZS_URL, TRAIL_STATUS_URL } from '../data/slovenia'
import { distanceKm } from '../lib/geo'
import type { PlaceDossier } from '../lib/wikidata'

interface PeakDetailsProps {
  place: Place
  hikeMark?: HikeMark
  countryMark?: CountryMark
  lastLocation: { lat: number; lon: number } | null
  dossier?: PlaceDossier | null
  dossierLoading?: boolean
  landformsLoading?: boolean
  density?: 'full' | 'card'
  onHikeMark: (mark: HikeMark) => void
  onOpenWeather: () => void
}

function blank(value: string | number | null | undefined): string {
  if (value == null || value === '') return '—'
  return String(value)
}

function distanceValue(place: Place, lastLocation: { lat: number; lon: number } | null): string {
  if (place.source === 'curated') {
    return place.distanceKm != null ? `${place.distanceKm} km trail` : '—'
  }
  if (!lastLocation) return '—'
  return `${distanceKm(lastLocation, place).toFixed(1)} km`
}

function elevationValue(place: Place): string {
  if (place.elevation == null) return '—'
  return place.elevationSource === 'dem' ? `${place.elevation} m · DEM` : `${place.elevation} m`
}

export function PeakDetails({
  place,
  hikeMark,
  countryMark,
  lastLocation,
  dossier,
  dossierLoading,
  landformsLoading,
  density = 'full',
  onHikeMark,
  onOpenWeather,
}: PeakDetailsProps) {
  const aliases = place.aliases?.length ? place.aliases.join(', ') : ''
  const landforms = place.nearbyLandforms ?? []
  const osmUrl = place.osmId ? `https://www.openstreetmap.org/${place.osmId}` : null
  const wikidataUrl = dossier?.wikidataUrl ?? (place.wikidataId ? `https://www.wikidata.org/wiki/${place.wikidataId}` : null)
  const compact = density === 'card'

  return (
    <div className={compact ? 'peak-details is-card' : 'peak-details'}>
      <h2>{place.name}</h2>
      <p className="peak-elev-hero">{elevationValue(place)}</p>
      <p className="peak-meta">
        {place.range || place.region}
        {' · '}
        {place.kind}
        {countryMark === 'visited' ? ' · Country visited' : ''}
      </p>
      <dl className="peak-stats">
        <div>
          <dt>{place.source === 'curated' ? 'Trail' : 'Distance'}</dt>
          <dd>{distanceValue(place, lastLocation)}</dd>
        </div>
        <div>
          <dt>Difficulty</dt>
          <dd>{place.difficulty}</dd>
        </div>
        <div>
          <dt>Rock</dt>
          <dd className="rock-readout">
            {place.geology.rock !== 'Unknown' && place.source === 'curated' && (
              <span className={`rock-swatch pattern-${place.geology.rock === 'Igneous/Metamorphic' ? 'igneous' : place.geology.rock.toLowerCase()}`} aria-hidden="true" />
            )}
            {place.geology.rock === 'Unknown' ? 'Not mapped' : place.geology.rock}
          </dd>
        </div>
      </dl>
      <section className="geology-block">
        <h3>Geology</h3>
        <p className="era">{place.geology.rock === 'Unknown' ? 'Geology not in the source data' : place.geology.era}</p>
        {!compact && (
          <p>
            {place.geology.rock === 'Unknown'
              ? 'This peak comes from OpenStreetMap or Wikidata. Those sources do not include rock type, so GeoPot leaves geology blank instead of guessing.'
              : place.geology.notes}
          </p>
        )}
      </section>
      {!compact && (
      <section className="dossier-block">
        <h3>Place notes</h3>
        {dossierLoading && <p className="faint">Loading Wikidata notes</p>}
        <dl className="dossier-list">
          <div>
            <dt>Range</dt>
            <dd>{blank(place.range)}</dd>
          </div>
          <div>
            <dt>Aliases</dt>
            <dd>{blank(aliases)}</dd>
          </div>
          <div>
            <dt>Description</dt>
            <dd>{blank(place.description)}</dd>
          </div>
          <div>
            <dt>Prominence</dt>
            <dd>{place.prominence != null ? `${place.prominence} m` : '—'}</dd>
          </div>
        </dl>
        <p className="faint source-links">
          {wikidataUrl && (
            <>
              <a href={wikidataUrl} target="_blank" rel="noreferrer">Wikidata</a>
            </>
          )}
          {dossier?.wikipediaUrl && (
            <>
              {wikidataUrl ? ' · ' : ''}
              <a href={dossier.wikipediaUrl} target="_blank" rel="noreferrer">Wikipedia</a>
            </>
          )}
          {osmUrl && (
            <>
              {(wikidataUrl || dossier?.wikipediaUrl) ? ' · ' : ''}
              <a href={osmUrl} target="_blank" rel="noreferrer">OpenStreetMap</a>
            </>
          )}
          {!wikidataUrl && !dossier?.wikipediaUrl && !osmUrl && !dossierLoading ? '—' : ''}
        </p>
        <p className="faint">Wikidata text is not used as rock identification.</p>
      </section>
      )}
      {!compact && (landformsLoading || landforms.length > 0) && (
        <section className="landform-block">
          <h3>Nearby OSM features</h3>
          {landformsLoading && landforms.length === 0 && <p className="faint">Looking up nearby mapped landforms</p>}
          {landforms.length > 0 && (
            <ul className="landform-list">
              {landforms.map((item) => (
                <li key={`${item.kind}-${item.name}`}>
                  <strong>{item.name}</strong>
                  <span>{item.kind} · {item.distanceKm} km</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      <div className="peak-actions">
        <button className="solid-btn" type="button" onClick={onOpenWeather}>Summit weather</button>
        <button className="chip" type="button" aria-pressed={hikeMark === 'completed'} onClick={() => onHikeMark('completed')}>Completed</button>
        <button className="chip" type="button" aria-pressed={hikeMark === 'wishlist'} onClick={() => onHikeMark('wishlist')}>Wishlist</button>
      </div>
      {!compact && place.countryCode === 'SI' && (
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
