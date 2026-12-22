import { useEffect, useRef, useState } from 'react'
import Globe from 'react-globe.gl'
import type { GlobeMethods } from 'react-globe.gl'
import type { CountryCollection, CountryFeature, CountryMark, Place } from '../types'
import { countryCodeOf } from '../lib/geo'

interface GlobeCanvasProps {
  countries: CountryCollection | null
  places: Place[]
  selectedCountry: string
  selectedPlaceId: string | null
  marks: Record<string, CountryMark>
  flyTo: { lat: number; lon: number } | null
  onCountryClick: (code: string) => void
  onPlaceClick: (place: Place) => void
}

export function GlobeCanvas({
  countries,
  places,
  selectedCountry,
  selectedPlaceId,
  marks,
  flyTo,
  onCountryClick,
  onPlaceClick,
}: GlobeCanvasProps) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const globeRef = useRef<GlobeMethods | undefined>(undefined)
  const [size, setSize] = useState({ width: 320, height: 360 })

  useEffect(() => {
    const node = wrapRef.current
    if (!node) return
    const update = () => {
      setSize({ width: node.clientWidth, height: node.clientHeight })
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!flyTo || !globeRef.current) return
    globeRef.current.pointOfView({ lat: flyTo.lat, lng: flyTo.lon, altitude: 1.7 }, 900)
  }, [flyTo])

  const features = (countries?.features ?? []).filter((feature) => countryCodeOf(feature) !== null)

  return (
    <div className="globe-canvas" ref={wrapRef} style={{ width: '100%', height: '100%' }}>
      <Globe
        ref={globeRef}
        width={size.width}
        height={size.height}
        backgroundColor="#070b12"
        globeImageUrl="//cdn.jsdelivr.net/npm/three-globe/example/img/earth-dark.jpg"
        bumpImageUrl="//cdn.jsdelivr.net/npm/three-globe/example/img/earth-topology.png"
        atmosphereColor="#d4a359"
        atmosphereAltitude={0.16}
        polygonsData={features}
        polygonCapColor={(feat) => {
          const code = countryCodeOf(feat as CountryFeature)
          if (code && marks[code] === 'visited') return 'rgba(212, 163, 89, 0.42)'
          if (code && marks[code] === 'wishlist') return 'rgba(212, 163, 89, 0.18)'
          if (code === selectedCountry) return 'rgba(212, 163, 89, 0.28)'
          return 'rgba(19, 26, 38, 0.18)'
        }}
        polygonSideColor={() => 'rgba(212, 163, 89, 0.08)'}
        polygonStrokeColor={() => 'rgba(232, 226, 214, 0.22)'}
        polygonAltitude={(feat) => (countryCodeOf(feat as CountryFeature) === selectedCountry ? 0.012 : 0.006)}
        polygonsTransitionDuration={300}
        onPolygonClick={(feat) => {
          const code = countryCodeOf(feat as CountryFeature)
          if (code) onCountryClick(code)
        }}
        pointsData={places}
        pointLat="lat"
        pointLng="lon"
        pointAltitude={(place) => 0.012 + Math.min(((place as Place).elevation ?? 800) / 180000, 0.04)}
        pointRadius={(place) => ((place as Place).id === selectedPlaceId ? 0.42 : 0.26)}
        pointColor={(place) => ((place as Place).id === selectedPlaceId ? '#f0d7a4' : '#d4a359')}
        pointLabel={(place) => (place as Place).name}
        onPointClick={(place) => onPlaceClick(place as Place)}
      />
    </div>
  )
}
