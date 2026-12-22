import { lazy, Suspense, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'

const GlobeCanvas = lazy(() => import('./components/GlobeCanvas').then((mod) => ({ default: mod.GlobeCanvas })))
import { FindsBoard } from './components/FindsBoard'
import { CloseIcon, FieldIcon, GlobeIcon, SearchIcon, WeatherIcon } from './components/Icons'
import { PeakDetails } from './components/PeakDetails'
import { TabNav } from './components/TabNav'
import { FIELD_GUIDE } from './data/fieldGuide'
import { SLOVENIA_CENTER, SLOVENIA_PLACES } from './data/slovenia'
import { DEFAULT_ALTITUDE, frameCountry, frameLocation, framePeak, type CameraTarget } from './lib/camera'
import { fillMissingElevations } from './lib/elevations'
import { completedPlaceIds } from './lib/finds'
import { countryCodeOf, distanceKm, featureBBox, featureContains, findCountryAt, loadCountries, requestLocation, toCountryOptions } from './lib/geo'
import { fetchNearbyLandforms } from './lib/landforms'
import { overlayDurationMs } from './lib/motion'
import { fetchCountryPlaces, localBBox, writeMergedCache } from './lib/overpass'
import { hikingSafety } from './lib/safety'
import { placeMatchesSearch, searchIncludes } from './lib/search'
import { exportStore, importStoreFile, loadStore, saveStore } from './lib/storage'
import { fetchElevation, fetchWeather, readWeatherCache, weatherLabel } from './lib/weather'
import { applyDossier, fetchPlaceDossier, type PlaceDossier } from './lib/wikidata'
import type {
  AppStore,
  CountryCollection,
  CountryMark,
  CountryOption,
  Difficulty,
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
const GUIDE_GROUPS = [
  ['rocks', 'Rocks'],
  ['mohs', 'Mohs hardness'],
  ['karst', 'Karst and landforms'],
] as const

function formatDay(date: string) {
  const value = new Date(`${date}T12:00:00`)
  return Number.isNaN(value.getTime())
    ? date
    : value.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
}

function sloveniaCamera(): CameraTarget {
  return { lat: SLOVENIA_CENTER.lat, lon: SLOVENIA_CENTER.lon, altitude: DEFAULT_ALTITUDE }
}

function isFallbackStatus(status: string | null): boolean {
  if (!status) return false
  return /Wikidata mountains|OpenStreetMap lookup|Wikidata mountains did not load|Places from OpenStreetMap\. Wikidata/i.test(status)
}

export default function App() {
  const [view, setView] = useState<ViewId>('globe')
  const [store, setStore] = useState<AppStore>(() => loadStore())
  const [countries, setCountries] = useState<CountryCollection | null>(null)
  const [countriesLoading, setCountriesLoading] = useState(true)
  const [countriesError, setCountriesError] = useState<string | null>(null)
  const [countriesNonce, setCountriesNonce] = useState(0)
  const [countryOptions, setCountryOptions] = useState<CountryOption[]>([])
  const [places, setPlaces] = useState<Place[]>(SLOVENIA_PLACES)
  const [selectedPlace, setSelectedPlace] = useState<Place | null>(SLOVENIA_PLACES[0])
  const [sheetOpen, setSheetOpen] = useState(false)
  const [sheetStop, setSheetStop] = useState<'half' | 'full'>('half')
  const [atlasStop, setAtlasStop] = useState<'peek' | 'open'>('peek')
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [countryQuery, setCountryQuery] = useState('')
  const [placeQuery, setPlaceQuery] = useState('')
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
  const [locationNote, setLocationNote] = useState(() => {
    const initial = loadStore()
    return initial.selectedCountry === 'SI'
      ? 'Slovenia until you share a location.'
      : 'Last selected country. Share a location to recenter.'
  })
  const [locationPromptDismissed, setLocationPromptDismissed] = useState(false)
  const [flyTo, setFlyTo] = useState<CameraTarget>(sloveniaCamera)
  const [weather, setWeather] = useState<WeatherSnapshot | null>(null)
  const [weatherError, setWeatherError] = useState<string | null>(null)
  const [weatherLoading, setWeatherLoading] = useState(false)
  const [guideQuery, setGuideQuery] = useState('')
  const [saveError, setSaveError] = useState<string | null>(null)
  const [importError, setImportError] = useState<string | null>(null)
  const placesRequest = useRef(0)
  const sessionCamera = useRef<CameraTarget>(sloveniaCamera())
  const dragStartY = useRef<number | null>(null)
  const framedOutlines = useRef(false)
  const sheetTimer = useRef(0)

  const selectedCountry = store.selectedCountry
  const lastLocation = store.lastLocation
  const lookupLocationKey = selectedCountry === 'SI'
    ? ''
    : `${lastLocation?.lat ?? ''}:${lastLocation?.lon ?? ''}`
  const countryName = countryOptions.find((item) => item.code === selectedCountry)?.name
    ?? (selectedCountry === 'SI' ? 'Slovenia' : selectedCountry)

  useEffect(() => {
    const error = saveStore(store)
    setSaveError(error)
  }, [store])

  useEffect(() => () => window.clearTimeout(sheetTimer.current), [])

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
      if (atlasStop === 'open') setAtlasStop('peek')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [atlasStop, drawerOpen, sheetOpen, sheetStop])

  useEffect(() => {
    const requestId = ++placesRequest.current
    async function loadPlaces() {
      if (selectedCountry === 'SI') {
        setPlaces(SLOVENIA_PLACES)
        setPlacesStatus(null)
        setPlacesStale(false)
        setPlacesLoading(false)
        setSelectedPlace((current) => current && current.countryCode === 'SI' ? current : SLOVENIA_PLACES[0])
        const filled = await fillMissingElevations(SLOVENIA_PLACES)
        if (requestId !== placesRequest.current) return
        const elevations = new Map(filled.map((place) => [place.id, place]))
        setPlaces((current) => current.map((place) => {
          const match = elevations.get(place.id)
          if (!match || place.elevation != null || match.elevation == null) return place
          return { ...place, elevation: match.elevation, elevationSource: 'dem' }
        }))
        setSelectedPlace((current) => {
          if (!current || current.countryCode !== 'SI') return current
          const match = elevations.get(current.id)
          if (!match || current.elevation != null || match.elevation == null) return current
          return { ...current, elevation: match.elevation, elevationSource: 'dem' }
        })
        return
      }
      if (!countries) {
        setPlacesLoading(!countriesError)
        if (countriesError) {
          setPlaces([])
          setSelectedPlace(null)
          setPlacesStatus('Country outlines failed, so this country lookup cannot start. Slovenia still lists curated places.')
          setPlacesStale(false)
        }
        return
      }
      setPlacesLoading(true)
      setPlacesStale(false)
      setPlaces([])
      setSelectedPlace(null)
      const feature = countries.features.find((item) => countryCodeOf(item) === selectedCountry)
      const option = countryOptions.find((item) => item.code === selectedCountry)
      const countryBox = feature ? featureBBox(feature) : undefined
      const userInside = Boolean(
        lastLocation && feature && featureContains(feature, lastLocation.lon, lastLocation.lat),
      )
      const center = userInside && lastLocation
        ? lastLocation
        : (option ?? (countryBox
          ? { lat: (countryBox.south + countryBox.north) / 2, lon: (countryBox.west + countryBox.east) / 2 }
          : { lat: 0, lon: 0 }))
      const bbox = countryBox ? localBBox(countryBox, center) : undefined
      const result = await fetchCountryPlaces(selectedCountry, bbox, userInside)
      if (requestId !== placesRequest.current) return
      const listed = result.places.filter((place) => place.countryCode === selectedCountry)
      setPlaces(listed)
      setPlacesStatus(result.error)
      setPlacesStale(result.stale)
      setSelectedPlace(listed[0] ?? null)
      setPlacesLoading(false)
      const filled = await fillMissingElevations(listed)
      if (requestId !== placesRequest.current) return
      const elevations = new Map(filled.map((place) => [place.id, place]))
      setPlaces((current) => current.map((place) => {
        const match = elevations.get(place.id)
        if (!match || place.elevation != null || match.elevation == null) return place
        return { ...place, elevation: match.elevation, elevationSource: 'dem' }
      }))
      setSelectedPlace((current) => {
        if (!current) return current
        const match = elevations.get(current.id)
        if (!match || current.elevation != null || match.elevation == null) return current
        return { ...current, elevation: match.elevation, elevationSource: 'dem' }
      })
      if (!result.stale && filled.length) writeMergedCache(selectedCountry, filled, bbox, userInside)
    }
    void loadPlaces()
  }, [selectedCountry, countries, countriesError, countryOptions, placesNonce, lookupLocationKey])

  useEffect(() => {
    if (!countries || framedOutlines.current) return
    const feature = countries.features.find((item) => countryCodeOf(item) === selectedCountry)
    if (!feature) return
    framedOutlines.current = true
    setFlyTo(frameCountry(featureBBox(feature)))
  }, [countries, selectedCountry])

  const kindFilters = useMemo(() => {
    const present = new Set(places.map((place) => place.kind))
    return ['All', ...KIND_ORDER.filter((item) => present.has(item))]
  }, [places])

  const filteredPlaces = useMemo(() => {
    const next = places.filter((place) => {
      const countryOk = place.countryCode === selectedCountry
      const difficultyOk = difficulty === 'All' || place.difficulty === difficulty
      const kindOk = kind === 'All' || place.kind === kind
      const rockOk = rock === 'All' || place.source !== 'curated' || place.geology.rock === rock
      const queryOk = placeMatchesSearch(place, placeQuery, countryName)
      return countryOk && difficultyOk && kindOk && rockOk && queryOk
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

  const groupedPlaces = useMemo(() => {
    const groups = new Map<string, Place[]>()
    for (const place of filteredPlaces) {
      const label = place.range || (place.source === 'curated' ? place.region : '') || countryName
      const list = groups.get(label) ?? []
      list.push(place)
      groups.set(label, list)
    }
    return [...groups.entries()]
  }, [filteredPlaces, countryName])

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

  function cameraForCountry(code: string): CameraTarget {
    const feature = countries?.features.find((item) => countryCodeOf(item) === code)
    if (feature) return frameCountry(featureBBox(feature))
    const option = countryOptions.find((item) => item.code === code)
    if (option) return { lat: option.lat, lon: option.lon, altitude: DEFAULT_ALTITUDE }
    if (code === 'SI') return sloveniaCamera()
    return sessionCamera.current
  }

  function selectCountry(code: string) {
    const option = countryOptions.find((item) => item.code === code)
    updateStore({ selectedCountry: code })
    setFlyTo(cameraForCountry(code))
    setLocationNote(`Showing ${option?.name ?? code}.`)
    setPlaceQuery('')
    setKind('All')
    setDifficulty('All')
    window.clearTimeout(sheetTimer.current)
    setDrawerOpen(false)
    setSheetOpen(false)
    setSheetStop('half')
    setAtlasStop('peek')
  }

  function openPlace(place: Place) {
    setSelectedPlace(place)
    setSheetStop('half')
    setAtlasStop('peek')
    setFlyTo(framePeak(place))
    window.clearTimeout(sheetTimer.current)
    const delay = overlayDurationMs(180)
    if (delay === 0) {
      setSheetOpen(true)
      return
    }
    setSheetOpen(false)
    sheetTimer.current = window.setTimeout(() => setSheetOpen(true), delay)
  }

  function changeView(next: ViewId) {
    window.clearTimeout(sheetTimer.current)
    if (next !== 'globe') setSheetOpen(false)
    setView(next)
  }

  function onAtlasDragStart(event: ReactPointerEvent<HTMLButtonElement>) {
    dragStartY.current = event.clientY
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function onAtlasDragEnd(event: ReactPointerEvent<HTMLButtonElement>) {
    if (dragStartY.current == null) return
    const delta = event.clientY - dragStartY.current
    dragStartY.current = null
    if (delta < -36) setAtlasStop('open')
    else if (delta > 36) setAtlasStop('peek')
    else setAtlasStop((current) => (current === 'peek' ? 'open' : 'peek'))
  }

  function onSheetDragStart(event: ReactPointerEvent<HTMLButtonElement>) {
    dragStartY.current = event.clientY
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function onSheetDragEnd(event: ReactPointerEvent<HTMLButtonElement>) {
    if (dragStartY.current == null) return
    const delta = event.clientY - dragStartY.current
    dragStartY.current = null
    if (delta < -36) setSheetStop('full')
    else if (delta > 48 && sheetStop === 'half') setSheetOpen(false)
    else if (delta > 36) setSheetStop('half')
    else setSheetStop((current) => (current === 'half' ? 'full' : 'half'))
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

  function stayOnCountry() {
    setLocationPromptDismissed(true)
    updateStore({ locationPrompt: 'stayed' })
    setLocationNote(`Staying on ${countryName}.`)
  }

  async function detectLocation() {
    setLocationPromptDismissed(true)
    try {
      const coords = await requestLocation()
      updateStore({ lastLocation: coords, locationPrompt: 'granted' })
      setFlyTo(frameLocation(coords))
      if (countries) {
        const feature = findCountryAt(countries, coords.lon, coords.lat)
        const code = feature ? countryCodeOf(feature) : null
        if (code) {
          updateStore((current) => ({ ...current, lastLocation: coords, selectedCountry: code, locationPrompt: 'granted' }))
          setLocationNote(`Centered on your location in ${feature ? feature.properties.ADMIN : code}.`)
          return
        }
      }
      setLocationNote('Location found. Country outlines were not ready, so the globe still moved to you.')
    } catch (error) {
      updateStore({ locationPrompt: 'stayed' })
      setFlyTo(cameraForCountry(selectedCountry === 'SI' ? 'SI' : selectedCountry))
      const fallback = selectedCountry === 'SI' ? 'Slovenia' : countryName
      setLocationNote(error instanceof Error ? `${error.message} Staying on ${fallback}.` : `Staying on ${fallback}.`)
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
  const visibleCountries = countryOptions.filter((item) => searchIncludes(item.name, countryQuery) || searchIncludes(item.code, countryQuery))
  const showLocationPrompt = store.locationPrompt === 'unset' && !locationPromptDismissed
  const globeOverlay = (() => {
    if (countriesLoading) return 'Loading country outlines.'
    if (countriesError) return countriesError
    if (placesLoading && selectedCountry !== 'SI') return `Looking up peaks for ${countryName}.`
    if (!placesLoading && selectedCountry !== 'SI' && places.length === 0) {
      return placesStatus ?? `No named peaks came back for ${countryName}.`
    }
    if (placesStale) return 'Peak lookup is unavailable. Showing the last saved list.'
    if (isFallbackStatus(placesStatus)) return placesStatus
    return null
  })()

  const tabItems = [
    ['globe', 'Globe', <GlobeIcon key="g" />],
    ['weather', 'Weather', <WeatherIcon key="w" />],
    ['field', 'Field', <FieldIcon key="f" />],
  ] as const
  const completedIds = completedPlaceIds(store)

  function openGuide(guideId: string) {
    setGuideQuery('')
    window.requestAnimationFrame(() => {
      document.getElementById(`guide-${guideId}`)?.scrollIntoView({ block: 'center' })
    })
  }

  return (
    <div className="app">
      <a className="skip-link" href="#main">Skip to atlas</a>
      <header className="topbar">
        <div className="brand">
          <h1>GeoPot</h1>
          <p>Hiking, geology, and mountain weather</p>
        </div>
        <TabNav className="top-nav" view={view} items={tabItems} onChange={changeView} />
        <button className="country-btn" type="button" onClick={() => setDrawerOpen(true)} aria-haspopup="dialog">
          <span>{countryName}</span>
        </button>
      </header>

      {showLocationPrompt && (
        <div className="location-chip" role="region" aria-label="Location">
          <p>Use a coarse location, or stay on {countryName}.</p>
          <div className="row">
            <button className="solid-btn" type="button" onClick={() => void detectLocation()}>Use location</button>
            <button className="ghost-btn" type="button" onClick={stayOnCountry}>Stay</button>
          </div>
        </div>
      )}

      {saveError && <div className="banner"><p>{saveError}</p></div>}

      <main className={view === 'globe' ? 'main is-globe' : 'main'} id="main">
        <section
          className={`globe-layout${view !== 'globe' ? ' is-parked' : ''}`}
          aria-hidden={view !== 'globe'}
          inert={view !== 'globe'}
        >
            <Suspense fallback={<div className="globe-stage"><div className="skeleton" style={{ margin: 16 }} /></div>}>
              <div className="globe-stage">
                <GlobeCanvas
                  countries={countries}
                  places={filteredPlaces}
                  selectedCountry={selectedCountry}
                  selectedPlaceId={selectedPlace?.id ?? null}
                  marks={store.countries}
                  flyTo={flyTo}
                  active={view === 'globe'}
                  viewOffsetY={sheetOpen ? -88 : 0}
                  completedIds={completedIds}
                  onCountryClick={selectCountry}
                  onPlaceClick={openPlace}
                  onCameraChange={(camera) => {
                    sessionCamera.current = camera
                  }}
                />
                <p className="globe-caption">Tap a country or peak</p>
                {globeOverlay && (
                  <div className="globe-overlay" role="status">
                    <p>{globeOverlay}</p>
                  </div>
                )}
              </div>
            </Suspense>
            <aside className={`panel atlas-panel ${atlasStop === 'open' ? 'is-open' : 'is-peek'}${sheetOpen ? ' is-behind-card' : ''}`}>
              <button
                className="sheet-handle-btn mobile-only"
                type="button"
                aria-expanded={atlasStop === 'open'}
                aria-label={atlasStop === 'open' ? 'Collapse atlas' : 'Expand atlas'}
                onPointerDown={onAtlasDragStart}
                onPointerUp={onAtlasDragEnd}
              >
                <span className="sheet-handle" />
              </button>
              <div className="atlas-head">
                <div>
                  <h2>{countryName}</h2>
                  <p className="faint">{locationNote} · {placesLoading ? 'Loading places' : `${filteredPlaces.length} ${filteredPlaces.length === 1 ? 'place' : 'places'}`}</p>
                </div>
                <div className="row desktop-only">
                  <button className="chip" type="button" aria-pressed={store.countries[selectedCountry] === 'visited'} onClick={() => markCountry(selectedCountry, 'visited')}>Visited</button>
                  <button className="chip" type="button" aria-pressed={store.countries[selectedCountry] === 'wishlist'} onClick={() => markCountry(selectedCountry, 'wishlist')}>Wishlist</button>
                </div>
              </div>
              <div className="atlas-peek-list mobile-only">
                <button className="ghost-btn atlas-open-btn" type="button" onClick={() => setAtlasStop('open')}>
                  Open list
                </button>
              </div>
              <div className="atlas-full">
              <div className="row mobile-only atlas-marks">
                <button className="chip" type="button" aria-pressed={store.countries[selectedCountry] === 'visited'} onClick={() => markCountry(selectedCountry, 'visited')}>Visited</button>
                <button className="chip" type="button" aria-pressed={store.countries[selectedCountry] === 'wishlist'} onClick={() => markCountry(selectedCountry, 'wishlist')}>Wishlist</button>
              </div>
              <div className="search-field">
                <SearchIcon />
                <input
                  className="search"
                  value={placeQuery}
                  onChange={(event) => setPlaceQuery(event.target.value)}
                  onFocus={() => setAtlasStop('open')}
                  placeholder="Search peaks and places"
                  aria-label="Search peaks and places"
                />
              </div>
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
              <div className="segmented sort-row" role="group" aria-label="Sort places">
                {(['elevation', 'name', ...(lastLocation ? ['nearby'] as const : [])] as PlaceSort[]).map((item) => (
                  <button key={item} className="chip" type="button" aria-pressed={sort === item} onClick={() => setSort(item)}>
                    {item === 'elevation' ? 'Elevation' : item === 'name' ? 'Name' : 'Nearby'}
                  </button>
                ))}
              </div>
              <div className="rock-row" role="group" aria-label="Rock type">
                {['All', ...ROCK_FILTERS].map((item) => (
                  <button key={item} className="chip" type="button" aria-pressed={rock === item} onClick={() => setRock(item)}>{item}</button>
                ))}
              </div>
              {selectedCountry !== 'SI' && rock !== 'All' && (
                <p className="status">Rock filters apply to curated geology. Lookup peaks stay listed because they have no rock type yet.</p>
              )}
              {placesLoading && <div className="skeleton" style={{ marginTop: 12 }} />}
              {(placesStatus || countriesError) && (
                <div className="status" aria-live="polite">
                  {countriesError && <p>{countriesError}</p>}
                  {placesStatus && <p>{placesStatus}</p>}
                  {countriesError && (
                    <button className="ghost-btn" type="button" onClick={() => setCountriesNonce((value) => value + 1)}>Retry outlines</button>
                  )}
                  {selectedCountry !== 'SI' && (places.length === 0 || placesStale) && (
                    <button className="ghost-btn" type="button" onClick={() => setPlacesNonce((value) => value + 1)}>Retry lookup</button>
                  )}
                </div>
              )}
              <div className="place-list">
                {groupedPlaces.map(([label, group]) => (
                  <section className="place-group" key={label}>
                    <h3>{label}</h3>
                    {group.map((place) => (
                      <button
                        key={place.id}
                        className="place-item"
                        type="button"
                        aria-current={selectedPlace?.id === place.id ? 'true' : undefined}
                        onClick={() => openPlace(place)}
                      >
                        <span>
                          <strong>{place.name}</strong>
                          <span>{place.difficulty} · {place.geology.rock} · {place.kind}</span>
                        </span>
                        <span className="place-elev">{place.elevation != null ? `${place.elevation} m` : '—'}</span>
                      </button>
                    ))}
                  </section>
                ))}
                {!placesLoading && filteredPlaces.length === 0 && (
                  <p className="muted">No places match these filters. Clear a filter or pick another country.</p>
                )}
              </div>
              {selectedPlace && (
                <div className="desktop-only desktop-details">
                  <PeakDetails
                    place={selectedPlace}
                    hikeMark={store.hikes[selectedPlace.id]?.mark}
                    countryMark={store.countries[selectedPlace.countryCode]}
                    lastLocation={lastLocation}
                    dossier={dossiers[selectedPlace.id]}
                    dossierLoading={dossierLoadingId === selectedPlace.id}
                    landformsLoading={landformsLoadingId === selectedPlace.id}
                    onHikeMark={(mark) => markHike(selectedPlace, mark)}
                    onOpenWeather={() => changeView('weather')}
                  />
                </div>
              )}
              </div>
            </aside>
          </section>

        {view === 'weather' && (
          <section className="weather-layout">
            <div className="panel weather-now">
              <h2>Summit weather</h2>
              <p className="muted">
                {selectedPlace ? selectedPlace.name : `Near ${countryName}`}
                {weather ? ` · model elevation ${Math.round(weather.elevation)} m` : ''}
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
                <h2 style={{ marginTop: 18 }}>3-day outlook</h2>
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
          <section className="field-layout">
            <FindsBoard
              store={store}
              countryOptions={countryOptions}
              places={places}
              onOpenGuide={openGuide}
            />
            <div className="panel">
              <h2>Field reference</h2>
              <div className="search-field">
                <SearchIcon />
                <input className="search" value={guideQuery} onChange={(event) => setGuideQuery(event.target.value)} placeholder="Search rocks, Mohs, karst terms" aria-label="Search field reference" />
              </div>
              {GUIDE_GROUPS.map(([group, label]) => {
                const entries = filteredGuide.filter((entry) => entry.group === group)
                if (!entries.length) return null
                return (
                  <section className="guide-group" key={group}>
                    <h3>{label}</h3>
                    <div className="guide-list">
                      {entries.map((entry) => (
                        <article className="guide-item" id={`guide-${entry.id}`} key={entry.id}>
                          <strong>{entry.title}</strong>
                          <p className="muted">{entry.body}</p>
                        </article>
                      ))}
                    </div>
                  </section>
                )
              })}
              {filteredGuide.length === 0 && <p className="muted">No cheat-sheet entries match that search.</p>}
            </div>
            <div className="panel">
              <h2>My log</h2>
              <div className="log-stats">
                <div><b>{visitedCount}</b><span className="faint">Countries visited</span></div>
                <div><b>{completedCount}</b><span className="faint">Peaks completed</span></div>
              </div>
              <div className="row">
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
                      className="note-field"
                      value={hike.note}
                      placeholder="Field notes"
                      aria-label={`Notes for ${hike.name}`}
                      onChange={(event) => {
                        const note = event.target.value
                        updateStore((current) => ({
                          ...current,
                          hikes: {
                            ...current.hikes,
                            [hike.placeId]: { ...hike, note },
                          },
                        }))
                      }}
                    />
                  </article>
                ))}
              </div>
              <p className="faint">Place data © OpenStreetMap contributors. Mountain fallback © Wikidata.</p>
            </div>
          </section>
        )}
      </main>

      <TabNav className="bottom-nav" view={view} items={tabItems} onChange={changeView} />

      {sheetOpen && selectedPlace && (
        <>
          <button className="sheet-backdrop mobile-only" type="button" aria-label="Close peak details" onClick={() => setSheetOpen(false)} />
          <div className={`sheet mobile-only ${sheetStop === 'full' ? 'is-full' : 'is-half'}`} role="dialog" aria-modal="true" aria-label={selectedPlace.name}>
            <button
              className="sheet-handle-btn"
              type="button"
              aria-expanded={sheetStop === 'full'}
              aria-label={sheetStop === 'full' ? 'Show field card' : 'Expand dossier'}
              onPointerDown={onSheetDragStart}
              onPointerUp={onSheetDragEnd}
            >
              <span className="sheet-handle" />
            </button>
            <div className="sheet-top">
              <span className="faint">{sheetStop === 'full' ? 'Peak dossier' : 'Field card'}</span>
              <div className="row">
                <button className="ghost-btn" type="button" onClick={() => setSheetStop(sheetStop === 'full' ? 'half' : 'full')}>
                  {sheetStop === 'full' ? 'Field card' : 'Full dossier'}
                </button>
                <button className="icon-btn" type="button" aria-label="Close peak details" onClick={() => setSheetOpen(false)}>
                  <CloseIcon />
                </button>
              </div>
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
          </div>
        </>
      )}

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
                  aria-current={item.code === selectedCountry ? 'true' : undefined}
                  onClick={() => selectCountry(item.code)}
                >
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
