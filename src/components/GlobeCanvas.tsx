import { useEffect, useRef, useState } from 'react'
import Globe from 'react-globe.gl'
import type { GlobeMethods } from 'react-globe.gl'
import type { CountryCollection, CountryFeature, CountryMark, Place } from '../types'
import { flyDurationMs, type CameraTarget } from '../lib/camera'
import { distanceKm, countryCodeOf } from '../lib/geo'
import { prefersReducedMotion } from '../lib/motion'

interface GlobeCanvasProps {
  countries: CountryCollection | null
  places: Place[]
  selectedCountry: string
  selectedPlaceId: string | null
  marks: Record<string, CountryMark>
  flyTo: CameraTarget | null
  active: boolean
  viewOffsetY?: number
  showPlaces?: boolean
  completedIds?: ReadonlySet<string>
  onCountryClick: (code: string) => void
  onPlaceClick: (place: Place) => void
  onCameraChange?: (camera: CameraTarget) => void
}

type HtmlItem =
  | (LabelItem & { htmlKind: 'label' })
  | (Place & { htmlKind: 'stamp' })

interface LabelItem extends Place {
  selected: boolean
  placement: 'above' | 'below' | 'left' | 'right'
}

const NEARBY_LABEL_KM = 90
const MAX_NEARBY_LABELS = 8
const LABEL_GAP_PX = 8

function facingCamera(globe: GlobeMethods, lat: number, lon: number): boolean {
  const camera = globe.camera().position
  const point = globe.getCoords(lat, lon, 0.01)
  return camera.x * point.x + camera.y * point.y + camera.z * point.z > 0
}

function boxesOverlap(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
): boolean {
  return !(
    a.x + a.w + LABEL_GAP_PX < b.x
    || b.x + b.w + LABEL_GAP_PX < a.x
    || a.y + a.h + LABEL_GAP_PX < b.y
    || b.y + b.h + LABEL_GAP_PX < a.y
  )
}

function nearbyCandidates(places: Place[], selected: Place | null): Place[] {
  if (!places.length) return []
  if (!selected) {
    return [...places]
      .sort((a, b) => (b.elevation ?? -1) - (a.elevation ?? -1))
      .slice(0, MAX_NEARBY_LABELS)
  }
  const nearby = places
    .filter((place) => place.id !== selected.id && distanceKm(selected, place) <= NEARBY_LABEL_KM)
    .sort((a, b) => distanceKm(selected, a) - distanceKm(selected, b))
    .slice(0, MAX_NEARBY_LABELS)
  return [selected, ...nearby]
}

export function GlobeCanvas({
  countries,
  places,
  selectedCountry,
  selectedPlaceId,
  marks,
  flyTo,
  active,
  viewOffsetY = 0,
  showPlaces = true,
  completedIds,
  onCountryClick,
  onPlaceClick,
  onCameraChange,
}: GlobeCanvasProps) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const globeRef = useRef<GlobeMethods | undefined>(undefined)
  const reticleRef = useRef<HTMLDivElement>(null)
  const nameplateRef = useRef<HTMLDivElement>(null)
  const lastCamera = useRef<CameraTarget | null>(null)
  const mountedRef = useRef(false)
  const activeRef = useRef(active)
  activeRef.current = active
  const onCameraChangeRef = useRef(onCameraChange)
  useEffect(() => {
    onCameraChangeRef.current = onCameraChange
  }, [onCameraChange])
  const [size, setSize] = useState({ width: 320, height: 360 })
  const [globeReady, setGlobeReady] = useState(false)
  const [labels, setLabels] = useState<LabelItem[]>([])
  const reducedMotion = prefersReducedMotion()
  const selectedPlace = places.find((place) => place.id === selectedPlaceId) ?? null
  const completed = completedIds ?? new Set<string>()

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  useEffect(() => {
    const node = wrapRef.current
    if (!node) return
    const update = () => {
      if (!mountedRef.current) return
      const width = node.clientWidth
      const height = node.clientHeight
      if (width < 2 || height < 2) return
      setSize((current) => (current.width === width && current.height === height ? current : { width, height }))
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const globe = globeRef.current
    if (!globeReady || !globe) return
    if (active) {
      globe.resumeAnimation()
      const camera = lastCamera.current
      if (camera) globe.pointOfView({ lat: camera.lat, lng: camera.lon, altitude: camera.altitude }, 0)
    } else {
      const pov = globe.pointOfView()
      lastCamera.current = { lat: pov.lat, lon: pov.lng, altitude: pov.altitude }
      globe.pauseAnimation()
    }
  }, [active, globeReady, countries])

  useEffect(() => {
    if (!flyTo || !globeReady) return
    let cancelled = false
    let tries = 0
    const fly = () => {
      const globe = globeRef.current
      if (cancelled) return
      if (!globe) {
        if (tries++ < 40) window.setTimeout(fly, 50)
        return
      }
      const current = globe.pointOfView()
      const from = lastCamera.current ?? {
        lat: current.lat,
        lon: current.lng,
        altitude: current.altitude,
      }
      const duration = flyDurationMs(from, flyTo)
      globe.pointOfView({ lat: flyTo.lat, lng: flyTo.lon, altitude: flyTo.altitude }, duration)
      lastCamera.current = flyTo
      onCameraChangeRef.current?.(flyTo)
    }
    fly()
    return () => {
      cancelled = true
    }
  }, [flyTo, globeReady])

  useEffect(() => {
    if (!globeReady || !active || !showPlaces) {
      setLabels((current) => (current.length ? [] : current))
      if (reticleRef.current) reticleRef.current.hidden = true
      if (nameplateRef.current) nameplateRef.current.hidden = true
      return
    }
    let cancelled = false
    let controls: ReturnType<GlobeMethods['controls']> | null = null
    let timer = 0

    const refresh = () => {
      const globe = globeRef.current
      if (!globe || cancelled) return
      const selected = places.find((place) => place.id === selectedPlaceId) ?? null
      const candidates = nearbyCandidates(places, selected)
      const kept: LabelItem[] = []
      const boxes: Array<{ x: number; y: number; w: number; h: number }> = []
      const viewWidth = wrapRef.current?.clientWidth || size.width
      const viewHeight = wrapRef.current?.clientHeight || size.height

      for (const place of candidates) {
        if (!facingCamera(globe, place.lat, place.lon)) continue
        const screen = globe.getScreenCoords(place.lat, place.lon, 0.02)
        if (screen.x < -40 || screen.y < -20 || screen.x > viewWidth + 40 || screen.y > viewHeight + 20) continue
        const selectedLabel = place.id === selectedPlaceId
        const width = Math.min(168, Math.max(72, place.name.length * 7.4 + 18))
        const height = selectedLabel ? 28 : 44
        const slots: Array<{ placement: LabelItem['placement']; box: { x: number; y: number; w: number; h: number } }> = [
          { placement: 'above', box: { x: screen.x - width / 2, y: screen.y - (selectedLabel ? 58 : 52), w: width, h: height } },
          { placement: 'below', box: { x: screen.x - width / 2, y: screen.y + 16, w: width, h: height } },
          { placement: 'right', box: { x: screen.x + 14, y: screen.y - height / 2, w: width, h: height } },
          { placement: 'left', box: { x: screen.x - width - 14, y: screen.y - height / 2, w: width, h: height } },
        ]
        if (selectedLabel) {
          kept.push({ ...place, selected: true, placement: 'above' })
          boxes.push(slots[0].box)
          continue
        }
        const open = slots.find((slot) => !boxes.some((other) => boxesOverlap(slot.box, other)))
        if (!open) continue
        kept.push({ ...place, selected: false, placement: open.placement })
        boxes.push(open.box)
        if (kept.filter((item) => !item.selected).length >= 4) break
      }

      if (!mountedRef.current) return
      setLabels((current) => {
        const token = (items: LabelItem[]) => items.map((item) => `${item.id}:${item.selected ? 1 : 0}:${item.placement}`).join('|')
        return token(current) === token(kept) ? current : kept
      })

      const reticle = reticleRef.current
      const nameplate = nameplateRef.current
      if (!selected || !reticle || !nameplate) {
        if (reticle) reticle.hidden = true
        if (nameplate) nameplate.hidden = true
        return
      }
      const screen = globe.getScreenCoords(selected.lat, selected.lon, 0.02)
      const visible = facingCamera(globe, selected.lat, selected.lon)
        && screen.x >= -20 && screen.y >= -20
        && screen.x <= viewWidth + 20 && screen.y <= viewHeight + 20
      reticle.hidden = !visible
      nameplate.hidden = !visible
      if (!visible) return
      reticle.style.transform = `translate(${screen.x}px, ${screen.y}px)`
      nameplate.style.transform = `translate(${screen.x}px, ${screen.y - 28}px) translate(-50%, -100%)`
      nameplate.textContent = selected.name
    }

    const start = () => {
      const globe = globeRef.current
      if (!globe || cancelled) {
        timer = window.setTimeout(start, 50)
        return
      }
      refresh()
      controls = globe.controls()
      controls.addEventListener('change', refresh)
      timer = window.setInterval(refresh, 180)
    }
    start()
    return () => {
      cancelled = true
      controls?.removeEventListener('change', refresh)
      window.clearTimeout(timer)
      window.clearInterval(timer)
    }
  }, [active, globeReady, places, selectedPlaceId, showPlaces, size.height, size.width])

  const features = (countries?.features ?? []).filter((feature) => countryCodeOf(feature) !== null)

  return (
    <div
      className="globe-canvas"
      ref={wrapRef}
      data-globe-canvas=""
      data-globe-ready={globeReady ? 'true' : 'false'}
      data-globe-active={active ? 'true' : 'false'}
      style={{ width: '100%', height: '100%' }}
    >
      <Globe
        ref={globeRef}
        width={size.width}
        height={size.height}
        animateIn={false}
        globeOffset={[0, viewOffsetY]}
        onGlobeReady={() => {
          const globe = globeRef.current
          if (globe) {
            for (const light of globe.lights()) {
              if ('intensity' in light) {
                light.intensity = Math.max(Number(light.intensity) || 0, 1.35)
              }
            }
            const renderer = globe.renderer()
            const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5)
            if (renderer.getPixelRatio() !== pixelRatio) renderer.setPixelRatio(pixelRatio)
            if (!activeRef.current) globe.pauseAnimation()
            else if (flyTo) globe.pointOfView({ lat: flyTo.lat, lng: flyTo.lon, altitude: flyTo.altitude }, 0)
          }
          window.requestAnimationFrame(() => {
            if (mountedRef.current) setGlobeReady(true)
          })
        }}
        backgroundColor="#070b12"
        globeImageUrl="https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-dark.jpg"
        bumpImageUrl="https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-topology.png"
        showAtmosphere
        atmosphereColor="#b98f55"
        atmosphereAltitude={0.11}
        polygonsData={features}
        polygonCapColor={(feat) => {
          const code = countryCodeOf(feat as CountryFeature)
          if (code && marks[code] === 'visited') return 'rgba(212, 163, 89, 0.46)'
          if (code && marks[code] === 'wishlist') return 'rgba(212, 163, 89, 0.22)'
          if (code === selectedCountry) return 'rgba(212, 163, 89, 0.32)'
          return 'rgba(19, 26, 38, 0.22)'
        }}
        polygonSideColor={() => 'rgba(212, 163, 89, 0.12)'}
        polygonStrokeColor={(feat) => (
          countryCodeOf(feat as CountryFeature) === selectedCountry
            ? 'rgba(240, 215, 164, 0.92)'
            : 'rgba(244, 241, 234, 0.22)'
        )}
        polygonAltitude={(feat) => (countryCodeOf(feat as CountryFeature) === selectedCountry ? 0.014 : 0.007)}
        polygonsTransitionDuration={reducedMotion || !active ? 0 : 300}
        onPolygonClick={(feat) => {
          const code = countryCodeOf(feat as CountryFeature)
          if (code) onCountryClick(code)
        }}
        pointsData={showPlaces ? places : []}
        pointLat="lat"
        pointLng="lon"
        pointAltitude={(place) => 0.014 + Math.min(((place as Place).elevation ?? 800) / 180000, 0.04)}
        pointRadius={(place) => ((place as Place).id === selectedPlaceId ? 0.38 : 0.24)}
        pointColor={(place) => {
          const item = place as Place
          if (item.id === selectedPlaceId) return '#f0d7a4'
          if (completed.has(item.id)) return '#e8c98a'
          return '#d4a359'
        }}
        pointLabel={(place) => (place as Place).name}
        onPointClick={(place) => onPlaceClick(place as Place)}
        ringsData={showPlaces && selectedPlace ? [selectedPlace] : []}
        ringLat="lat"
        ringLng="lon"
        ringAltitude={0.016}
        ringColor={() => (t: number) => `rgba(212, 163, 89, ${Math.max(0, 0.85 - t)})`}
        ringMaxRadius={2.6}
        ringPropagationSpeed={reducedMotion ? 0 : 1.15}
        ringRepeatPeriod={reducedMotion ? 0 : 1600}
        htmlElementsData={showPlaces ? [
          ...labels.filter((label) => !label.selected).map((label) => ({ ...label, htmlKind: 'label' as const })),
          ...places.filter((place) => completed.has(place.id)).map((place) => ({ ...place, htmlKind: 'stamp' as const })),
        ] : []}
        htmlLat="lat"
        htmlLng="lon"
        htmlAltitude={0.02}
        htmlTransitionDuration={0}
        htmlElement={(item) => {
          const entry = item as HtmlItem
          if (entry.htmlKind === 'stamp') {
            const el = document.createElement('span')
            el.className = 'peak-stamp'
            el.setAttribute('aria-hidden', 'true')
            el.title = `${entry.name} completed`
            return el
          }
          const place = entry
          const el = document.createElement('button')
          el.type = 'button'
          el.className = `globe-label is-${place.placement}`
          el.textContent = place.name
          el.setAttribute('aria-label', place.name)
          el.addEventListener('click', (event) => {
            event.stopPropagation()
            onPlaceClick(place)
          })
          return el
        }}
        onZoom={(pov) => {
          const camera = { lat: pov.lat, lon: pov.lng, altitude: pov.altitude }
          lastCamera.current = camera
          onCameraChangeRef.current?.(camera)
        }}
      />
      <div className="peak-reticle" ref={reticleRef} hidden={!showPlaces} aria-hidden="true" />
      <div className="peak-nameplate" ref={nameplateRef} hidden={!showPlaces} />
    </div>
  )
}
