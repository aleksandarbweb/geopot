import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js'
import logoSvg from '../assets/logo-mark.svg?raw'
import { BOOT_SESSION_KEY, prefersReducedMotion } from '../lib/motion'
import { LogoMark } from './LogoMark'

interface SplashIntroProps {
  onDone: () => void
}

export function shouldShowSplash() {
  if (typeof window === 'undefined') return false
  try {
    return sessionStorage.getItem(BOOT_SESSION_KEY) !== '1'
  } catch {
    return true
  }
}

export function markSplashSeen() {
  try {
    sessionStorage.setItem(BOOT_SESSION_KEY, '1')
  } catch {
    // Session storage is optional.
  }
}

function clamp01(value: number) {
  return Math.min(1, Math.max(0, value))
}

function inOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2
}

function outCubic(t: number) {
  return 1 - (1 - t) ** 3
}

function range(now: number, start: number, end: number) {
  return clamp01((now - start) / Math.max(1, end - start))
}

function fitForView(camera: THREE.PerspectiveCamera, rawSize: THREE.Vector3) {
  const distance = camera.position.z
  const visibleHeight = 2 * distance * Math.tan((camera.fov * Math.PI) / 360)
  const visibleWidth = visibleHeight * camera.aspect
  const target = Math.min(visibleWidth, visibleHeight) * 0.52
  return target / Math.max(rawSize.x, rawSize.y, 1)
}

export function SplashIntro({ onDone }: SplashIntroProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [leaving, setLeaving] = useState(false)
  const reduced = prefersReducedMotion()

  useEffect(() => {
    const done = () => {
      markSplashSeen()
      onDone()
    }

    if (reduced) {
      const timer = window.setTimeout(() => {
        setLeaving(true)
        window.setTimeout(done, 200)
      }, 350)
      return () => window.clearTimeout(timer)
    }

    const canvas = canvasRef.current
    if (!canvas) {
      done()
      return
    }

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setClearColor(0x0b0f17, 1)

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100)
    camera.position.set(0, 0.06, 7.4)

    scene.add(new THREE.AmbientLight(0xf4f1ea, 0.72))
    const key = new THREE.DirectionalLight(0xffe2b0, 1.9)
    key.position.set(-2.4, 3.1, 4.4)
    scene.add(key)
    const fill = new THREE.DirectionalLight(0x8fa3c4, 0.38)
    fill.position.set(3.2, -0.6, 2.2)
    scene.add(fill)
    const rim = new THREE.DirectionalLight(0xd4a359, 0.28)
    rim.position.set(0.4, 1.2, -3)
    scene.add(rim)

    const pivot = new THREE.Group()
    const group = new THREE.Group()
    pivot.add(group)
    scene.add(pivot)

    const loader = new SVGLoader()
    const parsed = loader.parse(logoSvg)
    const beds: THREE.Mesh[] = []
    let wall: THREE.Mesh | null = null

    parsed.paths.forEach((path, index) => {
      const shapes = path.toShapes()
      const color = index === 0 ? 0xd4a359 : 0xf0d7a4
      for (const shape of shapes) {
        const geometry = new THREE.ExtrudeGeometry(shape, {
          depth: 9,
          bevelEnabled: true,
          bevelThickness: 0.5,
          bevelSize: 0.3,
          bevelSegments: 3,
          curveSegments: 28,
        })
        const material = new THREE.MeshStandardMaterial({
          color,
          roughness: 0.42,
          metalness: 0.22,
          side: THREE.DoubleSide,
        })
        const mesh = new THREE.Mesh(geometry, material)
        group.add(mesh)
        if (index === 0) wall = mesh
        else beds.push(mesh)
      }
    })

    const rawSize = new THREE.Box3().setFromObject(group).getSize(new THREE.Vector3())
    let fit = 1

    const placeMark = () => {
      group.position.set(0, 0, 0)
      group.scale.set(1, 1, 1)
      fit = fitForView(camera, rawSize)
      group.scale.set(fit, -fit, fit)
      const fitted = new THREE.Box3().setFromObject(group)
      group.position.sub(fitted.getCenter(new THREE.Vector3()))
    }

    const resize = () => {
      const width = window.innerWidth
      const height = window.innerHeight
      renderer.setSize(width, height, false)
      camera.aspect = width / Math.max(height, 1)
      camera.updateProjectionMatrix()
      placeMark()
    }
    resize()
    window.addEventListener('resize', resize)

    const started = performance.now()
    let frame = 0
    let finished = false

    const finish = () => {
      if (finished) return
      finished = true
      markSplashSeen()
      setLeaving(true)
      window.setTimeout(onDone, 420)
    }

    const tick = (now: number) => {
      const t = Math.min(4200, now - started)
      const lift = inOutCubic(range(t, 280, 1180))
      const settle = outCubic(range(t, 1680, 2680))

      pivot.rotation.y = -0.62 + lift * 1.22
      pivot.rotation.x = 0.18 - lift * 0.08
      pivot.position.y = Math.sin(lift * Math.PI) * 0.1
      pivot.scale.setScalar(1 - settle * 0.22)
      group.scale.z = fit * (0.18 + lift * 0.82)

      beds.forEach((mesh, index) => {
        mesh.position.z = lift * (0.1 * (beds.length - index))
        const material = mesh.material as THREE.MeshStandardMaterial
        material.transparent = settle > 0
        material.opacity = 1 - settle
      })
      if (wall) {
        const material = wall.material as THREE.MeshStandardMaterial
        material.transparent = settle > 0
        material.opacity = 1 - settle
      }

      camera.position.z = 7.4 - lift * 0.7 + settle * 1.8
      camera.position.y = 0.06 + lift * 0.12
      camera.lookAt(0, 0, 0)
      renderer.setClearColor(0x0b0f17, 1 - settle)
      renderer.render(scene, camera)

      const globeReady = document.querySelector('[data-globe-ready="true"]') != null
      if (t >= 2680 && (globeReady || t >= 4200)) {
        finish()
        return
      }
      frame = window.requestAnimationFrame(tick)
    }
    frame = window.requestAnimationFrame(tick)

    const skip = () => {
      if (performance.now() - started < 450) return
      finish()
    }
    window.addEventListener('pointerdown', skip)
    window.addEventListener('keydown', skip)

    return () => {
      finished = true
      window.cancelAnimationFrame(frame)
      window.removeEventListener('resize', resize)
      window.removeEventListener('pointerdown', skip)
      window.removeEventListener('keydown', skip)
      renderer.dispose()
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose()
          const material = object.material
          if (Array.isArray(material)) material.forEach((item) => item.dispose())
          else material.dispose()
        }
      })
    }
  }, [onDone, reduced])

  return (
    <div className={`splash${leaving ? ' is-leaving' : ''}${reduced ? ' is-reduced' : ''}`} aria-hidden="true">
      {!reduced && <canvas ref={canvasRef} className="splash-canvas" />}
      <div className="splash-brand">
        <LogoMark className="splash-logo splash-logo-hold" />
      </div>
    </div>
  )
}
