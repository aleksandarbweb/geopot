import { useEffect, useRef, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { prefersReducedMotion } from '../lib/motion'

interface SheetProps {
  open: boolean
  title: string
  labelledBy?: string
  stop?: 'half' | 'full'
  children: ReactNode
  onClose: () => void
  onStopChange?: (stop: 'half' | 'full') => void
}

function rubberband(overshoot: number, dimension: number, constant = 0.55) {
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot))
}

function project(velocity: number, decelerationRate = 0.998) {
  return (velocity / 1000) * decelerationRate / (1 - decelerationRate)
}

export function Sheet({
  open,
  title,
  labelledBy,
  stop = 'half',
  children,
  onClose,
  onStopChange,
}: SheetProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  const drag = useRef({
    active: false,
    startY: 0,
    lastY: 0,
    lastT: 0,
    velocity: 0,
    offset: 0,
  })
  const springFrame = useRef(0)

  useEffect(() => {
    return () => {
      if (springFrame.current) window.cancelAnimationFrame(springFrame.current)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    const panel = panelRef.current
    if (!panel) return
    panel.style.animation = 'none'
    if (prefersReducedMotion()) {
      panel.style.transform = 'translateY(0px)'
      return
    }
    panel.style.transform = 'translateY(28px)'
    const frame = window.requestAnimationFrame(() => {
      panel.style.transition = 'transform 280ms cubic-bezier(0.16, 1, 0.3, 1)'
      panel.style.transform = 'translateY(0px)'
      window.setTimeout(() => {
        panel.style.transition = ''
      }, 300)
    })
    return () => window.cancelAnimationFrame(frame)
  }, [open, stop])

  if (!open) return null

  function heightStops() {
    const height = window.innerHeight
    const half = Math.min(height * 0.52, 560)
    const full = Math.max(half, height - 12)
    return { half, full, closed: 0 }
  }

  function currentTranslate() {
    const panel = panelRef.current
    if (!panel) return 0
    const match = panel.style.transform.match(/translateY\(([-\d.]+)px\)/)
    return match ? Number.parseFloat(match[1]) : 0
  }

  function setTranslate(value: number) {
    const panel = panelRef.current
    if (!panel) return
    panel.style.transform = `translateY(${value}px)`
  }

  function springTo(target: number, velocity: number, done?: () => void) {
    const panel = panelRef.current
    if (!panel || prefersReducedMotion()) {
      setTranslate(target)
      done?.()
      return
    }
    if (springFrame.current) window.cancelAnimationFrame(springFrame.current)
    let position = currentTranslate()
    let speed = velocity
    let last = performance.now()
    const stiffness = 280
    const damping = 28
    const tick = (now: number) => {
      const dt = Math.min(0.032, (now - last) / 1000)
      last = now
      const force = -stiffness * (position - target) - damping * speed
      speed += force * dt
      position += speed * dt
      setTranslate(position)
      if (Math.abs(position - target) < 0.4 && Math.abs(speed) < 8) {
        setTranslate(target)
        springFrame.current = 0
        done?.()
        return
      }
      springFrame.current = window.requestAnimationFrame(tick)
    }
    springFrame.current = window.requestAnimationFrame(tick)
  }

  function onPointerDown(event: ReactPointerEvent<HTMLElement>) {
    const target = event.target as HTMLElement
    if (target.closest('a, input, textarea')) return
    if (target.closest('button') && !target.closest('.sheet-handle-btn')) return
    drag.current = {
      active: true,
      startY: event.clientY,
      lastY: event.clientY,
      lastT: event.timeStamp,
      velocity: 0,
      offset: currentTranslate(),
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function onPointerMove(event: ReactPointerEvent<HTMLElement>) {
    if (!drag.current.active) return
    const raw = drag.current.offset + (event.clientY - drag.current.startY)
    const dt = Math.max(1, event.timeStamp - drag.current.lastT)
    drag.current.velocity = ((event.clientY - drag.current.lastY) / dt) * 1000
    drag.current.lastY = event.clientY
    drag.current.lastT = event.timeStamp
    const next = raw < 0 ? -rubberband(-raw, window.innerHeight) : raw
    setTranslate(next)
  }

  function onPointerUp() {
    if (!drag.current.active) return
    drag.current.active = false
    const offset = currentTranslate()
    const velocity = drag.current.velocity
    const projected = offset + project(velocity)
    const stops = heightStops()
    const travelToClose = stop === 'full' ? stops.full : stops.half

    if (projected > travelToClose * 0.38 || velocity > 900) {
      if (stop === 'full' && onStopChange && projected < travelToClose * 0.72 && velocity < 1400) {
        onStopChange('half')
        springTo(0, velocity)
        return
      }
      springTo(travelToClose, velocity, onClose)
      return
    }
    if (onStopChange && stop === 'half' && (projected < -36 || velocity < -700)) {
      onStopChange('full')
      springTo(0, velocity)
      return
    }
    springTo(0, velocity)
  }

  const blocking = stop === 'full'

  return (
    <>
      <button
        className={`sheet-backdrop${blocking ? ' is-blocking' : ' is-peek'}`}
        type="button"
        aria-label={`Close ${title}`}
        onClick={onClose}
        style={blocking ? undefined : { background: 'transparent', pointerEvents: 'none' }}
      />
      <div
        ref={panelRef}
        className={`sheet ${stop === 'full' ? 'is-full' : 'is-half'}`}
        role="dialog"
        aria-modal={blocking}
        aria-label={labelledBy ? undefined : title}
        aria-labelledby={labelledBy}
      >
        <div
          className="sheet-drag"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <button
            className="sheet-handle-btn"
            type="button"
            aria-label="Drag sheet"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          >
            <span className="sheet-handle" />
          </button>
        </div>
        {children}
      </div>
    </>
  )
}
