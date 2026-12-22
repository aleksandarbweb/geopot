import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'

const GlobeCanvas = lazy(() => import('./components/GlobeCanvas').then((mod) => ({ default: mod.GlobeCanvas })))
import { FieldIcon, GlobeIcon, WeatherIcon } from './components/Icons'
import { PeakDetails } from './components/PeakDetails'
import { FIELD_GUIDE } from './data/fieldGuide'
import { SLOVENIA_CENTER, SLOVENIA_PLACES } from './data/slovenia'
import { countryCodeOf, featureBBox, findCountryAt, loadCountries, requestLocation, toCountryOptions } from './lib/geo'
import { fetchCountryPlaces, localBBox } from './lib/overpass'
import { hikingSafety } from './lib/safety'
import { exportStore, importStoreFile, loadStore, saveStore } from './lib/storage'
import { fetchElevation, fetchWeather, readWeatherCache, weatherLabel } from './lib/weather'
import type {
  AppStore,
  CountryCollection,
  CountryMark,
  CountryOption,
  HikeMark,
  Place,
  RockType,
  ViewId,
  WeatherSnapshot,
} from './types'

const ROCK_FILTERS: RockType[] = ['Limestone', 'Dolomite', 'Flysch', 'Karst', 'Igneous/Metamorphic']

export default function App() {
  const [view, setView] = useState<ViewId>('globe')
  const [store, setStore] = useState<AppStore>(() => loadStore())
  const [countries, setCountries] = useState<CountryCollection | null>(null)
  const [countryOptions, setCountryOptions] = useState<CountryOption[]>([])
  const [places, setPlaces] = useState<Place[]>(SLOVENIA_PLACES)
  const [selectedPlace, setSelectedPlace] = useState<Place | null>(SLOVENIA_PLACES[0])
  const [sheetOpen, setSheetOpen] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [countryQuery, setCountryQuery] = useState('')
  const [difficulty, setDifficulty] = useState<string>('All')
  const [rock, setRock] = useState<string>('All')
  const [placesStatus, setPlacesStatus] = useState<string | null>(null)
  const [placesLoading, setPlacesLoading] = useState(false)
  const [placesNonce, setPlacesNonce] = useState(0)
  const [locationNote, setLocationNote] = useState('Using Slovenia until you share a location.')
  const [locationAsked, setLocationAsked] = useState(false)
  const [flyTo, setFlyTo] = useState(SLOVENIA_CENTER)
  const [weather, setWeather] = useState<WeatherSnapshot | null>(null)
  const [weatherError, setWeatherError] = useState<string | null>(null)
  const [weatherLoading, setWeatherLoading] = useState(false)
  const [guideQuery, setGuideQuery] = useState('')
  const [saveError, setSaveError] = useState<string | null>(null)
  const [importError, setImportError] = useState<string | null>(null)
  const placesRequest = useRef(0)

  const selectedCountry = store.selectedCountry
  const countryName = countryOptions.find((item) => item.code === selectedCountry)?.name
    ?? (selectedCountry === 'SI' ? 'Slovenia' : selectedCountry)

  useEffect(() => {
    const error = saveStore(store)
    setSaveError(error)
  }, [store])

  useEffect(() => {
    loadCountries()
      .then((collection) => {
        setCountries(collection)
        setCountryOptions(toCountryOptions(collection))
      })
      .catch(() => setPlacesStatus('Country outlines failed to load. The list still works for Slovenia.'))
  }, [])

  useEffect(() => {
    const requestId = ++placesRequest.current
    async function loadPlaces() {
      if (selectedCountry === 'SI') {
        setPlaces(SLOVENIA_PLACES)
        setPlacesStatus(null)
        setPlacesLoading(false)
        setSelectedPlace((current) => current && current.countryCode === 'SI' ? current : SLOVENIA_PLACES[0])
        return
      }
      if (!countries) {
        setPlacesLoading(true)
        return
      }
      setPlacesLoading(true)
      setPlaces([])
      setSelectedPlace(null)
      const feature = countries.features.find((item) => countryCodeOf(item) === selectedCountry)
      const option = countryOptions.find((item) => item.code === selectedCountry)
      const countryBox = feature ? featureBBox(feature) : undefined
      const bbox = countryBox
        ? localBBox(countryBox, option ?? { lat: (countryBox.south + countryBox.north) / 2, lon: (countryBox.west + countryBox.east) / 2 })
        : undefined
      const result = await fetchCountryPlaces(selectedCountry, bbox)
      if (requestId !== placesRequest.current) return
      setPlaces(result.places.filter((place) => place.countryCode === selectedCountry))
      setPlacesStatus(result.error)
      setSelectedPlace(result.places.find((place) => place.countryCode === selectedCountry) ?? null)
      setPlacesLoading(false)
    }
    void loadPlaces()
  }, [selectedCountry, countries, countryOptions, placesNonce])

  const filteredPlaces = useMemo(() => {
    return places.filter((place) => {
      const countryOk = place.countryCode === selectedCountry
      const difficultyOk = difficulty === 'All' || place.difficulty === difficulty
      const rockOk = rock === 'All' || place.source !== 'curated' || place.geology.rock === rock
      return countryOk && difficultyOk && rockOk
    })
  }, [places, difficulty, rock, selectedCountry])

  const weatherTarget = selectedPlace ?? {
    lat: store.lastLocation?.lat ?? SLOVENIA_CENTER.lat,
    lon: store.lastLocation?.lon ?? SLOVENIA_CENTER.lon,
    elevation: null,
    name: countryName,
  }

  useEffect(() => {
    if (view !== 'weather') return
    let cancelled = false
    async function loadWeather() {
      setWeatherLoading(true)
      setWeatherError(null)
      let elevation = selectedPlace?.elevation ?? null
      if (elevation == null) {
        elevation = await fetchElevation(weatherTarget.lat, weatherTarget.lon)
      }
      const cached = readWeatherCache(weatherTarget.lat, weatherTarget.lon, elevation)
      if (cached && !cancelled) setWeather(cached)
      try {
        const snapshot = await fetchWeather(weatherTarget.lat, weatherTarget.lon, elevation)
        if (!cancelled) setWeather(snapshot)
      } catch (error) {
        if (!cancelled) {
          setWeatherError(cached ? 'Live weather failed. Showing the last saved forecast.' : (error instanceof Error ? error.message : 'Weather unavailable.'))
        }
      } finally {
        if (!cancelled) setWeatherLoading(false)
      }
    }
    void loadWeather()
    return () => {
      cancelled = true
    }
  }, [view, selectedPlace, weatherTarget.lat, weatherTarget.lon])

  function updateStore(patch: Partial<AppStore> | ((current: AppStore) => AppStore)) {
    setStore((current) => (typeof patch === 'function' ? patch(current) : { ...current, ...patch }))
  }

  function selectCountry(code: string) {
    const option = countryOptions.find((item) => item.code === code)
    updateStore({ selectedCountry: code })
    if (option) setFlyTo({ lat: option.lat, lon: option.lon })
    else if (code === 'SI') setFlyTo(SLOVENIA_CENTER)
    setLocationNote(`Showing ${option?.name ?? code}.`)
    setDrawerOpen(false)
    setSheetOpen(false)
  }

  function markCountry(code: string, mark: CountryMark) {
    updateStore((current) => {
      const next = { ...current.countries }
      if (next[code] === mark) delete next[code]
      else next[code] = mark
      return { ...current, countries: next }
    })
  }

  function markHike(place: Place, mark: HikeMark) {
    updateStore((current) => {
      const existing = current.hikes[place.id]
      const next = { ...current.hikes }
      if (existing?.mark === mark) delete next[place.id]
      else {
        next[place.id] = {
          placeId: place.id,
          name: place.name,
          countryCode: place.countryCode,
          mark,
          note: existing?.note ?? '',
          updatedAt: new Date().toISOString(),
        }
      }
      return { ...current, hikes: next }
    })
  }

  async function detectLocation() {
    setLocationAsked(true)
    try {
      const coords = await requestLocation()
      updateStore({ lastLocation: coords })
      setFlyTo(coords)
      if (countries) {
        const feature = findCountryAt(countries, coords.lon, coords.lat)
        const code = feature ? countryCodeOf(feature) : null
        if (code) {
          updateStore((current) => ({ ...current, lastLocation: coords, selectedCountry: code }))
          setLocationNote(`Centered on your location in ${feature ? feature.properties.ADMIN : code}.`)
          return
        }
      }
      setLocationNote('Location found. Country outlines were not ready, so the globe still moved to you.')
    } catch (error) {
      updateStore({ selectedCountry: 'SI' })
      setFlyTo(SLOVENIA_CENTER)
      setLocationNote(error instanceof Error ? `${error.message} Showing Slovenia.` : 'Showing Slovenia.')
    }
  }

  const visitedCount = Object.values(store.countries).filter((mark) => mark === 'visited').length
  const completedCount = Object.values(store.hikes).filter((hike) => hike.mark === 'completed').length
  const safety = weather ? hikingSafety(weather) : null
  const filteredGuide = FIELD_GUIDE.filter((entry) => {
    const q = guideQuery.trim().toLowerCase()
    if (!q) return true
    return entry.title.toLowerCase().includes(q) || entry.body.toLowerCase().includes(q) || entry.keywords.some((word) => word.includes(q))
  })
  const visibleCountries = countryOptions.filter((item) => item.name.toLowerCase().includes(countryQuery.toLowerCase()) || item.code.toLowerCase().includes(countryQuery.toLowerCase()))

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <h1>GeoPot</h1>
          <p>Hiking, geology, and mountain weather</p>
        </div>
        <button className="country-btn" type="button" onClick={() => setDrawerOpen(true)}>
          {countryName}
        </button>
      </header>

      {!locationAsked && (
        <div className="banner">
          <p>Share a coarse location to center the globe and weather. If you skip this, GeoPot stays on Slovenia.</p>
          <div className="row">
            <button className="solid-btn" type="button" onClick={() => void detectLocation()}>Use my location</button>
            <button className="ghost-btn" type="button" onClick={() => { setLocationAsked(true); setLocationNote('Staying on Slovenia.') }}>Stay in Slovenia</button>
          </div>
        </div>
      )}

      {saveError && <div className="banner"><p>{saveError}</p></div>}

      <main className="main">
        {view === 'globe' && (
          <section className="globe-layout">
            <Suspense fallback={<div className="globe-stage"><div className="skeleton" style={{ margin: 16 }} /></div>}>
              <GlobeCanvas
                countries={countries}
                places={filteredPlaces}
                selectedCountry={selectedCountry}
                marks={store.countries}
                flyTo={flyTo}
                onCountryClick={selectCountry}
                onPlaceClick={(place) => {
                  setSelectedPlace(place)
                  setSheetOpen(true)
                }}
              />
            </Suspense>
            <aside className="panel">
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <h2>{countryName}</h2>
                <div className="row">
                  <button className="chip" type="button" aria-pressed={store.countries[selectedCountry] === 'visited'} onClick={() => markCountry(selectedCountry, 'visited')}>Visited</button>
                  <button className="chip" type="button" aria-pressed={store.countries[selectedCountry] === 'wishlist'} onClick={() => markCountry(selectedCountry, 'wishlist')}>Wishlist</button>
                </div>
              </div>
              <p className="faint">{locationNote}</p>
              <div className="row" style={{ marginTop: 10 }}>
                {['All', 'Easy', 'Moderate', 'Hard'].map((item) => (
                  <button key={item} className="chip" type="button" aria-pressed={difficulty === item} onClick={() => setDifficulty(item)}>{item}</button>
                ))}
              </div>
              <div className="row" style={{ marginTop: 8 }}>
                {['All', ...ROCK_FILTERS].map((item) => (
                  <button key={item} className="chip" type="button" aria-pressed={rock === item} onClick={() => setRock(item)}>{item}</button>
                ))}
              </div>
              {selectedCountry !== 'SI' && rock !== 'All' && (
                <p className="status">Rock filters apply to curated geology. Lookup peaks stay listed because they have no rock type yet.</p>
              )}
              {placesLoading && <div className="skeleton" style={{ marginTop: 12 }} />}
              {placesStatus && (
                <div className="status">
                  <p>{placesStatus.startsWith('Overpass') || placesStatus.includes('unavailable') || placesStatus.includes('non-JSON') ? 'Peak lookup is busy or unavailable. Slovenia still works, and you can retry this country.' : placesStatus}</p>
                  {selectedCountry !== 'SI' && (
                    <button className="ghost-btn" type="button" onClick={() => setPlacesNonce((value) => value + 1)}>Retry lookup</button>
                  )}
                </div>
              )}
              <div className="place-list">
                {filteredPlaces.map((place) => (
                  <button
                    key={place.id}
                    className="place-item"
                    type="button"
                    onClick={() => {
                      setSelectedPlace(place)
                      setSheetOpen(true)
                      setFlyTo({ lat: place.lat, lon: place.lon })
                    }}
                  >
                    <strong>{place.name}</strong>
                    <span>{place.elevation != null ? `${place.elevation} m · ` : ''}{place.difficulty} · {place.geology.rock}</span>
                  </button>
                ))}
                {!placesLoading && filteredPlaces.length === 0 && (
                  <p className="muted">No places match these filters. Clear a filter or pick another country.</p>
                )}
              </div>
              {selectedPlace && (
                <div className="desktop-only" style={{ marginTop: 14 }}>
                  <PeakDetails
                    place={selectedPlace}
                    hikeMark={store.hikes[selectedPlace.id]?.mark}
                    countryMark={store.countries[selectedPlace.countryCode]}
                    onHikeMark={(mark) => markHike(selectedPlace, mark)}
                    onOpenWeather={() => setView('weather')}
                  />
                </div>
              )}
            </aside>
          </section>
        )}

        {view === 'weather' && (
          <section className="weather-layout panel">
            <h2>Summit weather</h2>
            <p className="muted">
              {selectedPlace ? `${selectedPlace.name}` : `Near ${countryName}`}
              {weather ? ` · model elevation ${Math.round(weather.elevation)} m` : ''}
            </p>
            {weatherLoading && <div className="skeleton" />}
            {weatherError && <p className="status">{weatherError}</p>}
            {weather && (
              <>
                <div className="weather-grid">
                  <div className="metric"><b>{Math.round(weather.current.temperature)}°C</b><span>Temperature</span></div>
                  <div className="metric"><b>{Math.round(weather.current.windSpeed)} km/h</b><span>Wind · gusts {Math.round(weather.current.windGusts)}</span></div>
                  <div className="metric"><b>{Math.round(weather.current.precipitationProbability)}%</b><span>Precip. probability</span></div>
                  <div className="metric"><b>{Math.round(weather.current.cloudCover)}%</b><span>Cloud cover</span></div>
                  <div className="metric"><b>{weather.current.uvIndex.toFixed(1)}</b><span>UV index</span></div>
                  <div className="metric"><b>{weatherLabel(weather.current.weatherCode)}</b><span>Sky</span></div>
                </div>
                {safety && (
                  <div className={`safety ${safety.level}`}>
                    <strong>{safety.title}</strong>
                    <p className="muted">{safety.detail}</p>
                  </div>
                )}
                <h2>Next hours</h2>
                <div className="hourly">
                  {weather.hourly.map((hour) => (
                    <div className="hour" key={hour.time}>
                      <div className="faint">{hour.time.slice(11, 16)}</div>
                      <b>{Math.round(hour.temperature)}°</b>
                      <div className="faint">{Math.round(hour.precipitationProbability)}%</div>
                    </div>
                  ))}
                </div>
                <h2 style={{ marginTop: 16 }}>3-day outlook</h2>
                <div className="meta-grid">
                  {weather.daily.map((day) => (
                    <div className="metric" key={day.date}>
                      <b>{Math.round(day.tempMax)}° / {Math.round(day.tempMin)}°</b>
                      <span>{day.date} · {weatherLabel(day.weatherCode)} · rain {Math.round(day.precipProbMax)}%</span>
                    </div>
                  ))}
                </div>
              </>
            )}
            {selectedCountry === 'SI' && (
              <p className="faint" style={{ marginTop: 14 }}>
                Official mountain bulletin: <a href="https://meteo.arso.gov.si/met/sl/weather/bulletin/mountain/" target="_blank" rel="noreferrer">ARSO Gorski svet</a>
              </p>
            )}
            <p className="faint">Weather data by Open-Meteo.com</p>
          </section>
        )}

        {view === 'field' && (
          <section className="field-layout">
            <div className="panel">
              <h2>Field reference</h2>
              <input className="search" value={guideQuery} onChange={(event) => setGuideQuery(event.target.value)} placeholder="Search rocks, Mohs, karst terms" />
              <div className="guide-list">
                {filteredGuide.map((entry) => (
                  <article className="guide-item" key={entry.id}>
                    <strong>{entry.title}</strong>
                    <p className="muted">{entry.body}</p>
                  </article>
                ))}
                {filteredGuide.length === 0 && <p className="muted">No cheat-sheet entries match that search.</p>}
              </div>
            </div>
            <div className="panel" style={{ marginTop: 12 }}>
              <h2>My log</h2>
              <div className="meta-grid">
                <div className="metric"><b>{visitedCount}</b><span>Countries visited</span></div>
                <div className="metric"><b>{completedCount}</b><span>Peaks completed</span></div>
              </div>
              <div className="row" style={{ marginTop: 12 }}>
                <button className="solid-btn" type="button" onClick={() => exportStore(store)}>Export JSON</button>
                <label className="ghost-btn" style={{ display: 'inline-flex', alignItems: 'center' }}>
                  Import JSON
                  <input
                    type="file"
                    accept="application/json"
                    hidden
                    onChange={(event) => {
                      const file = event.target.files?.[0]
                      if (!file) return
                      void importStoreFile(file)
                        .then((next) => {
                          setStore(next)
                          setImportError(null)
                        })
                        .catch(() => setImportError('That file could not be imported. Export a GeoPot backup and try again.'))
                    }}
                  />
                </label>
              </div>
              {importError && <p className="status">{importError}</p>}
              <div className="log-list">
                {Object.values(store.hikes).length === 0 && (
                  <p className="muted">Mark a peak as Completed or Wishlist from its details. Notes stay on this device until you export them.</p>
                )}
                {Object.values(store.hikes).map((hike) => (
                  <article className="log-item" key={hike.placeId}>
                    <strong>{hike.name}</strong>
                    <p className="faint">{hike.mark} · {hike.countryCode}</p>
                    <textarea
                      className="search"
                      style={{ minHeight: 72, padding: 10 }}
                      value={hike.note}
                      placeholder="Field notes"
                      onChange={(event) => {
                        const note = event.target.value
                        updateStore((current) => ({
                          ...current,
                          hikes: {
                            ...current.hikes,
                            [hike.placeId]: { ...hike, note, updatedAt: new Date().toISOString() },
                          },
                        }))
                      }}
                    />
                  </article>
                ))}
              </div>
              <p className="faint">Place data © OpenStreetMap contributors.</p>
            </div>
          </section>
        )}
      </main>

      <nav className="bottom-nav" aria-label="Primary">
        {([
          ['globe', 'Globe', <GlobeIcon key="g" />],
          ['weather', 'Weather', <WeatherIcon key="w" />],
          ['field', 'Field', <FieldIcon key="f" />],
        ] as const).map(([id, label, icon]) => (
          <button key={id} className="tab" type="button" aria-current={view === id ? 'page' : undefined} onClick={() => setView(id)}>
            {icon}
            {label}
          </button>
        ))}
      </nav>

      {sheetOpen && selectedPlace && (
        <>
          <button className="sheet-backdrop mobile-only" type="button" aria-label="Close peak details" onClick={() => setSheetOpen(false)} />
          <div className="sheet mobile-only" role="dialog" aria-modal="true" aria-label={selectedPlace.name}>
            <div className="sheet-handle" />
            <PeakDetails
              place={selectedPlace}
              hikeMark={store.hikes[selectedPlace.id]?.mark}
              countryMark={store.countries[selectedPlace.countryCode]}
              onHikeMark={(mark) => markHike(selectedPlace, mark)}
              onOpenWeather={() => {
                setSheetOpen(false)
                setView('weather')
              }}
            />
          </div>
        </>
      )}

      {drawerOpen && (
        <div className="drawer">
          <button className="sheet-backdrop" type="button" aria-label="Close country list" onClick={() => setDrawerOpen(false)} />
          <div className="drawer-panel" role="dialog" aria-modal="true" aria-label="Choose a country">
            <h2>Countries</h2>
            <input className="search" value={countryQuery} onChange={(event) => setCountryQuery(event.target.value)} placeholder="Search countries" />
            <div className="country-list">
              {visibleCountries.map((item) => (
                <button key={item.code} className="country-item" type="button" onClick={() => selectCountry(item.code)}>
                  <strong>{item.name}</strong>
                  <div className="faint">{item.code}{store.countries[item.code] ? ` · ${store.countries[item.code]}` : ''}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
