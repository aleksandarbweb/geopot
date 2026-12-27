import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js'
import logoSvg from '../assets/logo-mark.svg?raw'
import { BOOT_SESSION_KEY, prefersReducedMotion } from '../lib/motion'
import { LogoMark } from './LogoMark'

interface SplashIntroProps {
  onDone: () => void
  onShow?: () => void
  onHold?: () => void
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

function smootherstep(t: number) {
  return t * t * t * (t * (t * 6 - 15) + 10)
}

function range(now: number, start: number, end: number) {
  return clamp01((now - start) / Math.max(1, end - start))
}

function fitForView(camera: THREE.PerspectiveCamera, rawSize: THREE.Vector3) {
  const distance = 7.4
  const visibleHeight = 2 * distance * Math.tan((camera.fov * Math.PI) / 360)
  const holdPx = Math.min(Math.min(window.innerWidth, window.innerHeight) * 0.544, 280)
  const markPx = holdPx * (117.52 / 128)
  const target = markPx * (visibleHeight / Math.max(window.innerHeight, 1))
  return target / Math.max(rawSize.x, rawSize.y, 1)
}

function globeBootReady() {
  return document.querySelector('[data-globe-ready="true"]') != null
    && document.querySelector('[data-countries-ready="true"]') != null
}

function globeIsActive() {
  return document.querySelector('[data-globe-active="true"]') != null
}

export function SplashIntro({ onDone, onShow, onHold }: SplashIntroProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const onDoneRef = useRef(onDone)
  const onShowRef = useRef(onShow)
  const onHoldRef = useRef(onHold)
  const reduced = prefersReducedMotion()

  onDoneRef.current = onDone
  onShowRef.current = onShow
  onHoldRef.current = onHold

  useEffect(() => {
    const root = rootRef.current
    let disposed = false
    let finished = false
    let frame = 0
    let holdTimer = 0
    let leaveTimer = 0
    let failsafeTimer = 0
    let renderer: THREE.WebGLRenderer | null = null
    let scene: THREE.Scene | null = null
    const bootStarted = performance.now()

    const beginLeave = () => {
      if (disposed) return
      root?.classList.add('is-leaving')
      leaveTimer = window.setTimeout(() => {
        if (!disposed) onDoneRef.current()
      }, 420)
    }

    const afterGlobeFrame = (then: () => void) => {
      const deadline = performance.now() + 2200
      const step = () => {
        if (disposed) return
        if (globeIsActive() || performance.now() > deadline) {
          frame = window.requestAnimationFrame(() => {
            frame = window.requestAnimationFrame(then)
          })
          return
        }
        frame = window.requestAnimationFrame(step)
      }
      frame = window.requestAnimationFrame(step)
    }

    const finish = () => {
      if (finished || disposed) return
      finished = true
      markSplashSeen()
      beginLeave()
      onShowRef.current?.()
    }

    const warmGlobe = (then: () => void) => {
      onShowRef.current?.()
      afterGlobeFrame(() => {
        if (disposed || finished) return
        onHoldRef.current?.()
        frame = window.requestAnimationFrame(then)
      })
    }

    const waitForBoot = (then: () => void, limitMs: number) => {
      const step = () => {
        if (disposed || finished) return
        if (globeBootReady() || performance.now() - bootStarted > limitMs) {
          then()
          return
        }
        frame = window.requestAnimationFrame(step)
      }
      frame = window.requestAnimationFrame(step)
    }

    failsafeTimer = window.setTimeout(() => {
      if (!disposed && !finished) finish()
    }, 9000)

    if (reduced) {
      waitForBoot(() => {
        warmGlobe(() => {
          holdTimer = window.setTimeout(finish, 80)
        })
      }, 4200)
      return () => {
        disposed = true
        finished = true
        window.cancelAnimationFrame(frame)
        window.clearTimeout(holdTimer)
        window.clearTimeout(leaveTimer)
        window.clearTimeout(failsafeTimer)
      }
    }

    const canvas = canvasRef.current
    if (!canvas || !root) {
      finish()
      return () => {
        disposed = true
        finished = true
        window.cancelAnimationFrame(frame)
        window.clearTimeout(holdTimer)
        window.clearTimeout(leaveTimer)
        window.clearTimeout(failsafeTimer)
      }
    }

    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: window.devicePixelRatio < 2,
        alpha: false,
        powerPreference: 'high-performance',
        stencil: false,
        depth: true,
      })
    } catch {
      holdTimer = window.setTimeout(finish, 420)
      return () => {
        disposed = true
        finished = true
        window.cancelAnimationFrame(frame)
        window.clearTimeout(holdTimer)
        window.clearTimeout(leaveTimer)
        window.clearTimeout(failsafeTimer)
      }
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5))
    renderer.setClearColor(0x0b0f17, 1)
    renderer.outputColorSpace = THREE.SRGBColorSpace

    scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 40)
    camera.position.set(0, 0.06, 7.4)

    scene.add(new THREE.AmbientLight(0xf4f1ea, 0.78))
    const key = new THREE.DirectionalLight(0xffe2b0, 1.7)
    key.position.set(-2.4, 3.1, 4.4)
    scene.add(key)
    const fill = new THREE.DirectionalLight(0x8fa3c4, 0.32)
    fill.position.set(3.2, -0.6, 2.2)
    scene.add(fill)

    const pivot = new THREE.Group()
    const group = new THREE.Group()
    pivot.add(group)
    scene.add(pivot)

    const beds: THREE.Mesh[] = []
    let rawSize = new THREE.Vector3(1, 1, 1)
    let fit = 1
    let liftNow = 0
    let started = 0
    let built = false

    const placeMark = () => {
      group.position.set(0, 0, 0)
      group.scale.set(1, 1, 1)
      fit = fitForView(camera, rawSize)
      group.scale.set(fit, -fit, fit * (0.18 + liftNow * 0.82))
      const fitted = new THREE.Box3().setFromObject(group)
      group.position.sub(fitted.getCenter(new THREE.Vector3()))
    }

    const resize = () => {
      if (!renderer) return
      const width = window.innerWidth
      const height = window.innerHeight
      renderer.setSize(width, height, false)
      camera.aspect = width / Math.max(height, 1)
      camera.updateProjectionMatrix()
      if (built) {
        placeMark()
        if (!started) renderStill()
      }
    }

    const renderStill = () => {
      if (!renderer || !scene) return
      pivot.rotation.set(0, 0, 0)
      pivot.position.set(0, 0, 0)
      pivot.scale.setScalar(1)
      camera.position.set(0, 0.06, 7.4)
      camera.lookAt(0, 0.02, 0)
      renderer.render(scene, camera)
    }

    const build = () => {
      if (disposed || !renderer || !scene) return
      try {
      const loader = new SVGLoader()
      const parsed = loader.parse(logoSvg)

      parsed.paths.forEach((path, index) => {
        const shapes = path.toShapes()
        const color = index === 0 ? 0xd4a359 : 0xf0d7a4
        for (const shape of shapes) {
          const geometry = new THREE.ExtrudeGeometry(shape, {
            depth: 8,
            bevelEnabled: true,
            bevelThickness: 0.42,
            bevelSize: 0.24,
            bevelSegments: 1,
            curveSegments: 12,
          })
          geometry.computeVertexNormals()
          const material = new THREE.MeshPhongMaterial({
            color,
            shininess: 26,
            specular: 0x3a2c16,
            side: THREE.DoubleSide,
          })
          const mesh = new THREE.Mesh(geometry, material)
          group.add(mesh)
          if (index !== 0) beds.push(mesh)
        }
      })

      rawSize = new THREE.Box3().setFromObject(group).getSize(new THREE.Vector3())
      built = true
      resize()
      renderer.compile(scene, camera)
      renderStill()
      root.classList.add('is-live')
      waitForBoot(() => {
        warmGlobe(() => {
          if (disposed || finished) return
          renderStill()
          holdTimer = window.setTimeout(() => {
            if (disposed || finished) return
            started = performance.now()
            frame = window.requestAnimationFrame(tick)
          }, 80)
        })
      }, 4200)
      } catch {
        finish()
      }
    }

    const tick = () => {
      if (disposed || finished || !renderer || !scene) return
      const t = performance.now() - started
      const lift = smootherstep(range(t, 0, 980))
      const settle = smootherstep(range(t, 1180, 1780))
      liftNow = lift

      pivot.rotation.y = lift * 0.78
      pivot.rotation.x = 0.04 + lift * 0.1
      pivot.position.y = Math.sin(lift * Math.PI) * 0.06
      pivot.scale.setScalar(1 - settle * 0.08)
      group.scale.z = fit * (0.18 + lift * 0.82)

      beds.forEach((mesh, index) => {
        mesh.position.z = lift * (0.08 * (beds.length - index))
      })

      camera.position.z = 7.4 - lift * 0.42 + settle * 0.35
      camera.position.y = 0.06 + lift * 0.08
      camera.lookAt(0, 0.02, 0)
      renderer.render(scene, camera)

      if (settle >= 1) {
        finish()
        return
      }

      frame = window.requestAnimationFrame(tick)
    }

    const skip = () => {
      if (performance.now() - bootStarted < 480) return
      finish()
    }

    resize()
    window.addEventListener('resize', resize)
    window.addEventListener('pointerdown', skip)
    window.addEventListener('keydown', skip)
    frame = window.requestAnimationFrame(build)

    return () => {
      disposed = true
      finished = true
      window.cancelAnimationFrame(frame)
      window.clearTimeout(holdTimer)
      window.clearTimeout(leaveTimer)
      window.clearTimeout(failsafeTimer)
      window.removeEventListener('resize', resize)
      window.removeEventListener('pointerdown', skip)
      window.removeEventListener('keydown', skip)
      renderer?.dispose()
      scene?.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose()
          const material = object.material
          if (Array.isArray(material)) material.forEach((item) => item.dispose())
          else material.dispose()
        }
      })
    }
  }, [reduced])

  return (
    <div
      ref={rootRef}
      className={`splash${reduced ? ' is-reduced' : ''}`}
      aria-hidden="true"
    >
      {!reduced && <canvas ref={canvasRef} className="splash-canvas" />}
      <div className="splash-brand">
        <LogoMark className="splash-logo splash-logo-hold" />
      </div>
    </div>
  )
}
