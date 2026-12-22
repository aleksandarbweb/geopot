import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { prefersReducedMotion } from '../lib/motion'
import type { ViewId } from '../types'

interface TabNavProps {
  view: ViewId
  className: string
  items: ReadonlyArray<readonly [ViewId, string, ReactNode]>
  onChange: (view: ViewId) => void
}

export function TabNav({ view, className, items, onChange }: TabNavProps) {
  const navRef = useRef<HTMLElement>(null)
  const [pill, setPill] = useState({ x: 0, y: 0, w: 0, h: 0, ready: false })
  const reduced = prefersReducedMotion()

  useLayoutEffect(() => {
    const nav = navRef.current
    if (!nav) return
    const update = () => {
      const active = nav.querySelector<HTMLElement>('[aria-current="page"]')
      if (!active) return
      const navBox = nav.getBoundingClientRect()
      const box = active.getBoundingClientRect()
      setPill({
        x: box.left - navBox.left,
        y: box.top - navBox.top,
        w: box.width,
        h: box.height,
        ready: true,
      })
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(nav)
    window.addEventListener('resize', update)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [view])

  return (
    <nav className={className} aria-label="Primary" ref={navRef}>
      <span
        className={`tab-pill${pill.ready ? ' is-ready' : ''}${reduced ? ' is-instant' : ''}`}
        aria-hidden="true"
        style={{
          width: pill.w,
          height: pill.h,
          transform: `translate(${pill.x}px, ${pill.y}px)`,
        }}
      />
      {items.map(([id, label, icon]) => (
        <button
          key={id}
          className="tab"
          type="button"
          aria-current={view === id ? 'page' : undefined}
          onClick={() => onChange(id)}
        >
          {icon}
          {label}
        </button>
      ))}
    </nav>
  )
}
