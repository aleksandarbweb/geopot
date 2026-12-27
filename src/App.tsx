import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'

const GlobeCanvas = lazy(() => import('./components/GlobeCanvas').then((mod) => ({ default: mod.GlobeCanvas })))
import { BackIcon, CloseIcon, FieldIcon, GlobeIcon, LocateIcon, SearchIcon, WeatherIcon, WorldIcon } from './components/Icons'
import { JournalBoard } from './components/JournalBoard'
import { LogoMark } from './components/LogoMark'
import { PeakDetails } from './components/PeakDetails'
import { Sheet } from './components/Sheet'
import { SplashIntro, shouldShowSplash } from './components/SplashIntro'
import { TabNav } from './components/TabNav'
import { SLOVENIA_CENTER, SLOVENIA_PLACES } from './data/slovenia'
import { frameCountry, frameLocation, framePeak, worldCamera, type CameraTarget } from './lib/camera'
import { fillMissingElevations } from './lib/elevations'
import { completedPlaceIds } from './lib/finds'
import { canonicalCountryCode, countryCodeOf, distanceKm, featureBBox, findCountryAt, loadCountries, requestLocation, toCountryOptions } from './lib/geo'
import { fetchNearbyLandforms } from './lib/landforms'
import { fetchCountryPlaces, readOverpassCache, writeMergedCache } from './lib/overpass'
import { filterPlaces, placeSubtitle, rankPlaces, visibleAtlasPlaces } from './lib/places'
import { hikingSafety } from './lib/safety'
import { searchIncludes } from './lib/search'
import { loadStore, saveStore } from './lib/storage'
import { fetchElevation, fetchWeather, readWeatherCache, weatherLabel } from './lib/weather'
import { applyDossier, fetchPlaceDossier, type PlaceDossier } from './lib/wikidata'
import type {
  AppStore,
  CountryCollection,
  CountryMark,
  CountryOption,
  Difficulty,
  HikeLogEntry,
  HikeMark,
  Place,
  PlaceKind,
  PlaceSort,
  RockType,
  ViewId,
  WeatherSnapshot,
} from './types'

const ROCK_FILTERS: RockType[] = ['Limestone', 'Dolomite', 'Flysch', 'Karst', 'Igneous/Metamorphic']
const DIFFICULTY_FILTERS: Array<'All' | Difficulty> = ['All', 'Easy', 'Moderate', 'Hard', 'Unrated']
const KIND_ORDER: PlaceKind[] = ['peak', 'summit', 'viewpoint', 'hut', 'plateau', 'valley', 'gorge', 'karst']

function formatDay(date: string) {
  const value = new Date(`${date}T12:00:00`)
  return Number.isNaN(value.getTime())
    ? date
    : value.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
}

export default function App() {
  const [splashDone, setSplashDone] = useState(() => !shouldShowSplash())
  const [globeShown, setGlobeShown] = useState(() => !shouldShowSplash())
  const [view, setView] = useState<ViewId>('globe')
  const [store, setStore] = useState<AppStore>(() => loadStore())
  const [countries, setCountries] = useState<CountryCollection | null>(null)
  const [countriesLoading, setCountriesLoading] = useState(true)
  const [countriesError, setCountriesError] = useState<string | null>(null)
  const [countriesNonce, setCountriesNonce] = useState(0)
  const [countryOptions, setCountryOptions] = useState<CountryOption[]>([])
  const [places, setPlaces] = useState<Place[]>(SLOVENIA_PLACES)
  const [selectedPlace, setSelectedPlace] = useState<Place | null>(null)
  const [globeMode, setGlobeMode] = useState<'world' | 'country'>('world')
  const [countryMenuOpen, setCountryMenuOpen] = useState(false)
  const [countryStop, setCountryStop] = useState<'half' | 'full'>('half')
  const [countryNotesOpen, setCountryNotesOpen] = useState(false)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [sheetStop, setSheetStop] = useState<'half' | 'full'>('half')
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [countryQuery, setCountryQuery] = useState('')
  const [placeQuery, setPlaceQuery] = useState('')
  const [showAllPeaks, setShowAllPeaks] = useState(false)
  const [difficulty, setDifficulty] = useState<string>('All')
  const [kind, setKind] = useState<string>('All')
  const [sort, setSort] = useState<PlaceSort>('elevation')
  const [rock, setRock] = useState<string>('All')
  const [dossiers, setDossiers] = useState<Record<string, PlaceDossier | null>>({})
  const [dossierLoadingId, setDossierLoadingId] = useState<string | null>(null)
  const [landformsLoadingId, setLandformsLoadingId] = useState<string | null>(null)
  const [placesStatus, setPlacesStatus] = useState<string | null>(null)
  const [placesStale, setPlacesStale] = useState(false)
  const [placesLoading, setPlacesLoading] = useState(false)
  const [placesNonce, setPlacesNonce] = useState(0)
  const [locationNote, setLocationNote] = useState('Spin the globe and tap a country.')
  const [locating, setLocating] = useState(false)
  const [flyTo, setFlyTo] = useState<CameraTarget>(() => worldCamera())
  const [weather, setWeather] = useState<WeatherSnapshot | null>(null)
  const [weatherError, setWeatherError] = useState<string | null>(null)
  const [weatherLoading, setWeatherLoading] = useState(false)
  const [guideQuery, setGuideQuery] = useState('')
  const [saveError, setSaveError] = useState<string | null>(null)
  const [importError, setImportError] = useState<string | null>(null)
  const placesRequest = useRef(0)
  const sessionCamera = useRef<CameraTarget>(worldCamera())

  const selectedCountry = store.selectedCountry
  const lastLocation = store.lastLocation
  const countryName = countryOptions.find((item) => item.code === selectedCountry)?.name
    ?? (selectedCountry === 'SI' ? 'Slovenia' : selectedCountry)
  const countryFocused = globeMode === 'country'

  const finishSplash = useCallback(() => {
    setGlobeShown(true)
    setSplashDone(true)
  }, [])
  const showGlobe = useCallback(() => setGlobeShown(true), [])
  const holdGlobe = useCallback(() => setGlobeShown(false), [])

  useEffect(() => {
    const error = saveStore(store)
    setSaveError(error)
  }, [store])

  useEffect(() => {
    if (splashDone) return
    void import('./components/GlobeCanvas')
    const earth = new Image()
    earth.src = 'https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-dark.jpg'
    const bump = new Image()
    bump.src = 'https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-topology.png'
  }, [splashDone])

  useEffect(() => {
    if (globeMode !== 'world') return
    const sync = () => setFlyTo(worldCamera())
    window.addEventListener('resize', sync)
    return () => window.removeEventListener('resize', sync)
  }, [globeMode])

  useEffect(() => {
    setCountriesLoading(true)
    setCountriesError(null)
    loadCountries()
      .then((collection) => {
        setCountries(collection)
        setCountryOptions(toCountryOptions(collection))
        setCountriesLoading(false)
      })
      .catch(() => {
        setCountries(null)
        setCountriesLoading(false)
        setCountriesError('Country outlines failed to load. The list still works.')
      })
  }, [countriesNonce])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      if (drawerOpen) {
        setDrawerOpen(false)
        return
      }
      if (sheetOpen && sheetStop === 'full') {
        setSheetStop('half')
        return
      }
      if (sheetOpen) {
        setSheetOpen(false)
        return
      }
      if (countryMenuOpen) {
        setCountryMenuOpen(false)
        setGlobeMode('world')
        setFlyTo(worldCamera())
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [countryMenuOpen, drawerOpen, sheetOpen, sheetStop])

  useEffect(() => {
    if (!countryFocused) return
    const requestId = ++placesRequest.current
    async function loadPlaces() {
      if (selectedCountry === 'SI') {
        setPlaces(SLOVENIA_PLACES)
        setPlacesStatus(null)
        setPlacesStale(false)
        setPlacesLoading(false)
        const filled = await fillMissingElevations(SLOVENIA_PLACES)
        if (requestId !== placesRequest.current) return
        const elevations = new Map(filled.map((place) => [place.id, place]))
        setPlaces((current) => current.map((place) => {
          const match = elevations.get(place.id)
          if (!match || place.elevation != null || match.elevation == null) return place
          return { ...place, elevation: match.elevation, elevationSource: 'dem' }
        }))
        return
      }
      if (!countries) {
        setPlacesLoading(!countriesError)
        if (countriesError) {
          setPlaces([])
          setPlacesStatus('Country outlines failed, so this country lookup cannot start. Slovenia still lists curated places.')
          setPlacesStale(false)
        }
        return
      }
      const cached = readOverpassCache(selectedCountry)
      if (cached?.length) {
        setPlaces(rankPlaces(cached.filter((place) => place.countryCode === selectedCountry)))
        setPlacesLoading(false)
      } else {
        setPlacesLoading(true)
        setPlaces([])
      }
      setPlacesStale(false)
      const result = await fetchCountryPlaces(selectedCountry)
      if (requestId !== placesRequest.current) return
      const listed = rankPlaces(result.places.filter((place) => place.countryCode === selectedCountry))
      setPlaces(listed)
      setPlacesStatus(result.error)
      setPlacesStale(result.stale)
      setPlacesLoading(false)
      const filled = await fillMissingElevations(listed)
      if (requestId !== placesRequest.current) return
      const elevations = new Map(filled.map((place) => [place.id, place]))
      setPlaces((current) => current.map((place) => {
        const match = elevations.get(place.id)
        if (!match || place.elevation != null || match.elevation == null) return place
        return { ...place, elevation: match.elevation, elevationSource: 'dem' }
      }))
      if (!result.stale && filled.length) writeMergedCache(selectedCountry, filled)
    }
    void loadPlaces()
  }, [countryFocused, selectedCountry, countries, countriesError, placesNonce])

  const kindFilters = useMemo(() => {
    const present = new Set(places.map((place) => place.kind))
    return ['All', ...KIND_ORDER.filter((item) => present.has(item))]
  }, [places])

  const filteredPlaces = useMemo(() => {
    const next = filterPlaces(places, {
      countryCode: selectedCountry,
      query: placeQuery,
      countryName,
      kind,
      difficulty,
      rock,
    })
    const ranked = [...next]
    if (sort === 'name') ranked.sort((a, b) => a.name.localeCompare(b.name))
    else if (sort === 'nearby' && lastLocation) {
      ranked.sort((a, b) => distanceKm(lastLocation, a) - distanceKm(lastLocation, b))
    } else {
      ranked.sort((a, b) => (b.elevation ?? -1) - (a.elevation ?? -1))
    }
    return ranked
  }, [places, difficulty, kind, rock, selectedCountry, placeQuery, countryName, sort, lastLocation])

  const atlasPlaces = useMemo(
    () => visibleAtlasPlaces(filteredPlaces, { query: placeQuery, showAll: showAllPeaks, kind }),
    [filteredPlaces, placeQuery, showAllPeaks, kind],
  )

  const countryHighPoint = useMemo(() => {
    return [...places]
      .filter((place) => place.countryCode === selectedCountry && place.elevation != null)
      .sort((a, b) => (b.elevation ?? -1) - (a.elevation ?? -1))[0] ?? null
  }, [places, selectedCountry])
  const weatherTarget = selectedPlace ?? countryHighPoint ?? {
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
      let elevation = selectedPlace?.elevation ?? weatherTarget.elevation ?? null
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
  }, [view, selectedPlace, weatherTarget.lat, weatherTarget.lon, weatherTarget.elevation])

  function updateStore(patch: Partial<AppStore> | ((current: AppStore) => AppStore)) {
    setStore((current) => (typeof patch === 'function' ? patch(current) : { ...current, ...patch }))
  }

  function cameraForCountry(code: string): CameraTarget {
    const feature = countries?.features.find((item) => countryCodeOf(item) === code)
    if (feature) return frameCountry(featureBBox(feature))
    const option = countryOptions.find((item) => item.code === code)
    if (option) return { lat: option.lat, lon: option.lon, altitude: 1.05 }
    return sessionCamera.current
  }

  function backToWorld() {
    setCountryMenuOpen(false)
    setSheetOpen(false)
    setSelectedPlace(null)
    setGlobeMode('world')
    setFlyTo(worldCamera())
    setLocationNote('Spin the globe and tap a country.')
    setShowAllPeaks(false)
    setPlaceQuery('')
  }

  function openCountry(code: string) {
    code = canonicalCountryCode(code)
    const option = countryOptions.find((item) => item.code === code)
    updateStore({ selectedCountry: code })
    setFlyTo(cameraForCountry(code))
    setLocationNote(`${option?.name ?? code}`)
    setPlaceQuery('')
    setKind('All')
    setDifficulty('All')
    setShowAllPeaks(false)
    setDrawerOpen(false)
    setSheetOpen(false)
    setSelectedPlace(null)
    if (code === 'SI') {
      setPlaces(SLOVENIA_PLACES)
      setPlacesStatus(null)
      setPlacesStale(false)
      setPlacesLoading(false)
    } else {
      setPlaces([])
      setPlacesLoading(true)
    }
    setGlobeMode('country')
    setCountryStop('half')
    setCountryNotesOpen(Boolean(store.countryNotes[code]))
    setCountryMenuOpen(true)
    setView('globe')
  }

  function openPlace(place: Place) {
    setSelectedPlace(place)
    setSheetStop('half')
    setFlyTo(framePeak(place))
    setCountryMenuOpen(false)
    setSheetOpen(true)
    setGlobeMode('country')
  }

  function changeView(next: ViewId) {
    if (next === 'globe' && view === 'globe' && (countryMenuOpen || globeMode === 'country')) {
      backToWorld()
      return
    }
    if (next !== 'globe') {
      setSheetOpen(false)
      setCountryMenuOpen(false)
    }
    setView(next)
  }

  useEffect(() => {
    if (!selectedPlace) return
    const place = selectedPlace
    let cancelled = false
    async function loadDetails() {
      setDossierLoadingId(place.id)
      setLandformsLoadingId(place.id)
      const dossierTask = fetchPlaceDossier(place).then((dossier) => {
        if (cancelled) return
        setDossiers((current) => ({ ...current, [place.id]: dossier }))
        if (!dossier) return
        setPlaces((current) => current.map((item) => (item.id === place.id ? applyDossier(item, dossier) : item)))
        setSelectedPlace((current) => (current?.id === place.id ? applyDossier(current, dossier) : current))
      }).finally(() => {
        if (!cancelled) setDossierLoadingId((current) => (current === place.id ? null : current))
      })
      const landformTask = fetchNearbyLandforms(place).then((landforms) => {
        if (cancelled) return
        setPlaces((current) => current.map((item) => (item.id === place.id ? { ...item, nearbyLandforms: landforms } : item)))
        setSelectedPlace((current) => (current?.id === place.id ? { ...current, nearbyLandforms: landforms } : current))
      }).finally(() => {
        if (!cancelled) setLandformsLoadingId((current) => (current === place.id ? null : current))
      })
      await Promise.allSettled([dossierTask, landformTask])
    }
    void loadDetails()
    return () => {
      cancelled = true
    }
  }, [selectedPlace?.id])

  function markCountry(code: string, mark: CountryMark) {
    updateStore((current) => {
      const next = { ...current.countries }
      if (next[code] === mark) delete next[code]
      else next[code] = mark
      return { ...current, countries: next }
    })
  }

  function setCountryNote(code: string, note: string) {
    updateStore((current) => ({
      ...current,
      countryNotes: { ...current.countryNotes, [code]: note },
    }))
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
          elevation: place.elevation,
          source: place.source,
          ...(place.source === 'curated' && place.geology.rock !== 'Unknown' ? { rock: place.geology.rock } : {}),
        }
      }
      return { ...current, hikes: next }
    })
  }

  function setHikeNote(placeId: string, note: string) {
    updateStore((current) => {
      const hike = current.hikes[placeId]
      if (!hike) return current
      return { ...current, hikes: { ...current.hikes, [placeId]: { ...hike, note } } }
    })
  }

  async function detectLocation() {
    setLocating(true)
    try {
      const coords = await requestLocation()
      updateStore({ lastLocation: coords, locationPrompt: 'granted' })
      setFlyTo(frameLocation(coords))
      setSheetOpen(false)
      setCountryMenuOpen(false)
      if (countries) {
        const feature = findCountryAt(countries, coords.lon, coords.lat)
        const code = feature ? countryCodeOf(feature) : null
        if (code) {
          updateStore((current) => ({ ...current, lastLocation: coords, selectedCountry: code, locationPrompt: 'granted' }))
          setGlobeMode('world')
          setLocationNote(`You are in ${feature ? feature.properties.ADMIN : code}.`)
          return
        }
      }
      setGlobeMode('world')
      setLocationNote('Moved to your location.')
    } catch (error) {
      updateStore({ locationPrompt: 'stayed' })
      setLocationNote(error instanceof Error ? error.message : 'Location is unavailable.')
    } finally {
      setLocating(false)
    }
  }

  function openHike(hike: HikeLogEntry) {
    const live = places.find((place) => place.id === hike.placeId)
      ?? SLOVENIA_PLACES.find((place) => place.id === hike.placeId)
    if (live) {
      openCountry(live.countryCode)
      openPlace(live)
      return
    }
    openCountry(hike.countryCode || selectedCountry)
  }

  const safety = weather ? hikingSafety(weather) : null
  const visibleCountries = countryOptions.filter((item) => (
    searchIncludes(item.name, countryQuery)
    || searchIncludes(item.code, countryQuery)
    || (item.code === 'RS' && searchIncludes('Kosovo', countryQuery))
  ))
  const globeOverlay = (() => {
    if (countriesLoading) return 'Loading country outlines.'
    if (countriesError) return countriesError
    if (countryFocused && placesLoading && selectedCountry !== 'SI') return `Looking up peaks for ${countryName}.`
    if (countryFocused && !placesLoading && selectedCountry !== 'SI' && places.length === 0) {
      return placesStatus ?? `No named peaks came back for ${countryName}.`
    }
    if (placesStale) return 'Peak lookup is unavailable. Showing the last saved list.'
    return null
  })()

  const tabItems = [
    ['globe', 'Globe', <GlobeIcon key="g" />],
    ['weather', 'Weather', <WeatherIcon key="w" />],
    ['field', 'Field', <FieldIcon key="f" />],
  ] as const
  const completedIds = completedPlaceIds(store)
  const hiddenPeakCount = Math.max(0, filteredPlaces.length - atlasPlaces.length)

  return (
    <div className={`app${splashDone ? ' is-ready' : ''}`}>
      {!splashDone && <SplashIntro onDone={finishSplash} onShow={showGlobe} onHold={holdGlobe} />}
      <a className="skip-link" href="#main">Skip to atlas</a>

      <header className="topbar">
        <div className="brand">
          <LogoMark className="brand-mark" />
          <h1>GeoPot</h1>
        </div>
        <TabNav className="top-nav" view={view} items={tabItems} onChange={changeView} />
        <div className="top-actions">
          {view === 'globe' && globeMode === 'country' && (
            <button className="icon-btn glass-btn" type="button" aria-label="Back to globe" onClick={backToWorld}>
              <WorldIcon />
            </button>
          )}
          <button className="icon-btn glass-btn" type="button" aria-label="Search countries" onClick={() => setDrawerOpen(true)}>
            <SearchIcon />
          </button>
        </div>
      </header>

      {saveError && <div className="banner"><p>{saveError}</p></div>}

      <main className={view === 'globe' ? 'main is-globe' : 'main'} id="main">
        <section
          className={`globe-layout${view !== 'globe' ? ' is-parked' : ''}`}
          aria-hidden={view !== 'globe'}
          inert={view !== 'globe'}
        >
          <Suspense fallback={<div className="globe-stage"><div className="skeleton" /></div>}>
            <div className="globe-stage" data-countries-ready={countriesLoading ? 'false' : 'true'}>
              <GlobeCanvas
                countries={countries}
                places={atlasPlaces}
                selectedCountry={countryFocused ? selectedCountry : ''}
                selectedPlaceId={selectedPlace?.id ?? null}
                marks={store.countries}
                flyTo={flyTo}
                active={view === 'globe' && globeShown}
                viewOffsetY={countryMenuOpen || sheetOpen ? -48 : 0}
                showPlaces={countryFocused && view === 'globe'}
                completedIds={completedIds}
                onCountryClick={openCountry}
                onPlaceClick={openPlace}
                onCameraChange={(camera) => {
                  sessionCamera.current = camera
                }}
              />
              {view === 'globe' && (
                <div className="globe-hud">
                  {countryFocused ? <p className="globe-caption">{countryName}</p> : <span />}
                  <button
                    className={`locate-btn${locating ? ' is-busy' : ''}`}
                    type="button"
                    aria-label="Go to my location"
                    onClick={() => void detectLocation()}
                  >
                    <LocateIcon />
                  </button>
                </div>
              )}
              {globeOverlay && (
                <div className="globe-overlay" role="status">
                  <p>{globeOverlay}</p>
                </div>
              )}
            </div>
          </Suspense>
        </section>

        {view === 'weather' && (
          <section className="weather-layout">
            <div className="panel weather-now">
              <p className="weather-place">{selectedPlace ? selectedPlace.name : (countryHighPoint?.name ?? countryName)}</p>
              <p className="muted">
                {weather ? `${Math.round(weather.elevation)} m` : 'Elevation-aware forecast'}
              </p>
              {weatherLoading && <div className="skeleton" />}
              {weatherError && <p className="status">{weatherError}</p>}
              {weather && (
                <>
                  <div className="weather-hero">
                    <p className="weather-temp">{Math.round(weather.current.temperature)}°</p>
                    <p className="muted">{weatherLabel(weather.current.weatherCode)}</p>
                  </div>
                  {safety && (
                    <div className={`safety ${safety.level}`}>
                      <strong>{safety.title}</strong>
                      <p className="muted">{safety.detail}</p>
                    </div>
                  )}
                  <div className="weather-meta">
                    <div><b>{Math.round(weather.current.windSpeed)} km/h</b><span>Wind · gusts {Math.round(weather.current.windGusts)}</span></div>
                    <div><b>{Math.round(weather.current.precipitationProbability)}%</b><span>Precip. probability</span></div>
                    <div><b>{Math.round(weather.current.cloudCover)}%</b><span>Cloud cover</span></div>
                    <div><b>{weather.current.uvIndex.toFixed(1)}</b><span>UV index</span></div>
                  </div>
                </>
              )}
              {selectedCountry === 'SI' && (
                <p className="faint" style={{ marginTop: 14 }}>
                  Official mountain bulletin: <a href="https://meteo.arso.gov.si/met/sl/weather/bulletin/mountain/" target="_blank" rel="noreferrer">ARSO Gorski svet</a>
                </p>
              )}
              <p className="faint">Weather data by Open-Meteo.com</p>
            </div>
            {weather && (
              <div className="panel weather-ahead">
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
                <h2 className="outlook-title">3-day outlook</h2>
                <div className="outlook">
                  {weather.daily.map((day) => (
                    <div className="outlook-row" key={day.date}>
                      <div>
                        <b>{formatDay(day.date)}</b>
                        <div className="faint">{weatherLabel(day.weatherCode)} · rain {Math.round(day.precipProbMax)}%</div>
                      </div>
                      <b>{Math.round(day.tempMax)}° / {Math.round(day.tempMin)}°</b>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {view === 'field' && (
          <JournalBoard
            store={store}
            countryOptions={countryOptions}
            guideQuery={guideQuery}
            importError={importError}
            onGuideQuery={setGuideQuery}
            onOpenCountry={openCountry}
            onOpenHike={openHike}
            onCountryNote={setCountryNote}
            onHikeNote={setHikeNote}
            onJournalNote={(note) => updateStore({ journalNote: note })}
            onImport={setStore}
            onImportError={setImportError}
          />
        )}
      </main>

      <TabNav className="bottom-nav" view={view} items={tabItems} onChange={changeView} />

      <Sheet
        open={countryMenuOpen && view === 'globe'}
        title={countryName}
        stop={countryStop}
        onClose={backToWorld}
        onStopChange={setCountryStop}
      >
        <div className="sheet-top">
          <button className="icon-btn" type="button" aria-label="Back to globe" onClick={backToWorld}>
            <BackIcon />
          </button>
          <div className="sheet-title">
            <h2 id="country-sheet-title">{countryName}</h2>
            <p className="faint">{placesLoading ? 'Loading peaks' : `${atlasPlaces.length} notable ${atlasPlaces.length === 1 ? 'place' : 'places'}`}</p>
          </div>
          <button className="icon-btn" type="button" aria-label="Close country menu" onClick={backToWorld}>
            <CloseIcon />
          </button>
        </div>
        <div className="row country-marks">
          <button className="chip" type="button" aria-pressed={store.countries[selectedCountry] === 'visited'} onClick={() => markCountry(selectedCountry, 'visited')}>Visited</button>
          <button className="chip" type="button" aria-pressed={store.countries[selectedCountry] === 'wishlist'} onClick={() => markCountry(selectedCountry, 'wishlist')}>Wishlist</button>
          <button className="chip" type="button" onClick={() => changeView('weather')}>Weather</button>
        </div>
        <div className="ios-group country-note-group">
          <button className="ios-row" type="button" onClick={() => setCountryNotesOpen((value) => !value)}>
            <span>
              <strong>Notes</strong>
              <em>{(store.countryNotes[selectedCountry] ?? '').trim() || `Add a note for ${countryName}`}</em>
            </span>
          </button>
          {countryNotesOpen && (
            <div className="ios-editor">
              <textarea
                className="note-field"
                value={store.countryNotes[selectedCountry] ?? ''}
                placeholder={`Notes on ${countryName}`}
                aria-label={`Notes for ${countryName}`}
                onChange={(event) => setCountryNote(selectedCountry, event.target.value)}
              />
            </div>
          )}
        </div>
        <div className="search-field">
          <SearchIcon />
          <input
            className="search"
            value={placeQuery}
            onChange={(event) => {
              setPlaceQuery(event.target.value)
              setCountryStop('full')
            }}
            placeholder="Search peaks"
            aria-label="Search peaks"
          />
        </div>
        {countryStop === 'full' && (
          <>
            <div className="segmented difficulty-row" role="group" aria-label="Difficulty">
              {DIFFICULTY_FILTERS.map((item) => (
                <button key={item} className="chip" type="button" aria-pressed={difficulty === item} onClick={() => setDifficulty(item)}>{item}</button>
              ))}
            </div>
            <div className="rock-row" role="group" aria-label="Place kind">
              {kindFilters.map((item) => (
                <button key={item} className="chip" type="button" aria-pressed={kind === item} onClick={() => setKind(item)}>{item === 'All' ? 'All kinds' : item}</button>
              ))}
            </div>
            {selectedCountry === 'SI' && (
              <div className="rock-row" role="group" aria-label="Rock type">
                {['All', ...ROCK_FILTERS].map((item) => (
                  <button key={item} className="chip" type="button" aria-pressed={rock === item} onClick={() => setRock(item)}>{item}</button>
                ))}
              </div>
            )}
            <div className="segmented sort-row" role="group" aria-label="Sort places">
              {(['elevation', 'name', ...(lastLocation ? ['nearby'] as const : [])] as PlaceSort[]).map((item) => (
                <button key={item} className="chip" type="button" aria-pressed={sort === item} onClick={() => setSort(item)}>
                  {item === 'elevation' ? 'Highest' : item === 'name' ? 'Name' : 'Nearby'}
                </button>
              ))}
            </div>
          </>
        )}
        {placesLoading && <div className="skeleton" />}
        {(placesStatus || countriesError) && countryFocused && selectedCountry !== 'SI' && (places.length === 0 || placesStale || countriesError) && (
          <div className="status" aria-live="polite">
            {countriesError && <p>{countriesError}</p>}
            {placesStatus && selectedCountry !== 'SI' && (places.length === 0 || placesStale) && <p>{placesStatus}</p>}
            {countriesError && (
              <button className="ghost-btn" type="button" onClick={() => setCountriesNonce((value) => value + 1)}>Retry outlines</button>
            )}
            {selectedCountry !== 'SI' && (places.length === 0 || placesStale) && (
              <button className="ghost-btn" type="button" onClick={() => setPlacesNonce((value) => value + 1)}>Retry lookup</button>
            )}
          </div>
        )}
        <div className="place-list">
          {atlasPlaces.map((place) => (
            <button
              key={place.id}
              className="place-item"
              type="button"
              aria-current={selectedPlace?.id === place.id ? 'true' : undefined}
              onClick={() => openPlace(place)}
            >
              <span>
                <strong>{place.name}</strong>
                <span>{placeSubtitle(place)}</span>
              </span>
              <span className="place-elev">{place.elevation != null ? `${place.elevation} m` : '—'}</span>
            </button>
          ))}
          {!placesLoading && atlasPlaces.length === 0 && (
            <p className="muted">No notable peaks match. Search, or show more places.</p>
          )}
        </div>
        {hiddenPeakCount > 0 && !showAllPeaks && !placeQuery && (
          <button className="ghost-btn show-more" type="button" onClick={() => { setShowAllPeaks(true); setCountryStop('full') }}>
            Show {hiddenPeakCount} more
          </button>
        )}
        <p className="faint sheet-hint">Swipe down to return to the globe.</p>
      </Sheet>

      <Sheet
        open={sheetOpen && Boolean(selectedPlace) && view === 'globe'}
        title={selectedPlace?.name ?? 'Peak'}
        stop={sheetStop}
        onClose={() => {
          setSheetOpen(false)
          setCountryMenuOpen(true)
          if (selectedCountry) setFlyTo(cameraForCountry(selectedCountry))
        }}
        onStopChange={setSheetStop}
      >
        {selectedPlace && (
          <>
            <div className="sheet-top">
              <button
                className="icon-btn"
                type="button"
                aria-label="Back to country"
                onClick={() => {
                  setSheetOpen(false)
                  setCountryMenuOpen(true)
                  setFlyTo(cameraForCountry(selectedCountry))
                }}
              >
                <BackIcon />
              </button>
              <span className="faint">{sheetStop === 'full' ? 'Peak dossier' : 'Field card'}</span>
              <button className="icon-btn" type="button" aria-label="Close peak details" onClick={() => setSheetOpen(false)}>
                <CloseIcon />
              </button>
            </div>
            <PeakDetails
              place={selectedPlace}
              hikeMark={store.hikes[selectedPlace.id]?.mark}
              countryMark={store.countries[selectedPlace.countryCode]}
              lastLocation={lastLocation}
              dossier={dossiers[selectedPlace.id]}
              dossierLoading={dossierLoadingId === selectedPlace.id}
              landformsLoading={landformsLoadingId === selectedPlace.id}
              density={sheetStop === 'full' ? 'full' : 'card'}
              onHikeMark={(mark) => markHike(selectedPlace, mark)}
              onOpenWeather={() => changeView('weather')}
            />
            <textarea
              className="note-field"
              value={store.hikes[selectedPlace.id]?.note ?? ''}
              placeholder="Peak notes"
              aria-label={`Notes for ${selectedPlace.name}`}
              onChange={(event) => {
                const note = event.target.value
                updateStore((current) => {
                  const existing = current.hikes[selectedPlace.id]
                  if (!existing) {
                    return {
                      ...current,
                      hikes: {
                        ...current.hikes,
                        [selectedPlace.id]: {
                          placeId: selectedPlace.id,
                          name: selectedPlace.name,
                          countryCode: selectedPlace.countryCode,
                          mark: 'wishlist',
                          note,
                          updatedAt: new Date().toISOString(),
                          elevation: selectedPlace.elevation,
                          source: selectedPlace.source,
                        },
                      },
                    }
                  }
                  return {
                    ...current,
                    hikes: { ...current.hikes, [selectedPlace.id]: { ...existing, note } },
                  }
                })
              }}
            />
          </>
        )}
      </Sheet>

      {drawerOpen && (
        <div className="drawer">
          <button className="sheet-backdrop" type="button" aria-label="Close country list" onClick={() => setDrawerOpen(false)} />
          <div className="drawer-panel" role="dialog" aria-modal="true" aria-label="Choose a country">
            <div className="sheet-top">
              <h2>Countries</h2>
              <button className="icon-btn" type="button" aria-label="Close country list" onClick={() => setDrawerOpen(false)}>
                <CloseIcon />
              </button>
            </div>
            <div className="search-field">
              <SearchIcon />
              <input className="search" value={countryQuery} onChange={(event) => setCountryQuery(event.target.value)} placeholder="Search countries" aria-label="Search countries" />
            </div>
            <div className="country-list">
              {visibleCountries.map((item) => (
                <button
                  key={item.code}
                  className="country-item"
                  type="button"
                  aria-current={item.code === selectedCountry && countryFocused ? 'true' : undefined}
                  onClick={() => openCountry(item.code)}
                >
                  <strong>{item.name}</strong>
                  <div className="faint">{item.code}{store.countries[item.code] ? ` · ${store.countries[item.code]}` : ''}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      <p className="sr-only" aria-live="polite">{locationNote}</p>
    </div>
  )
}
