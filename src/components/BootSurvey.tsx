import { useEffect, useState } from 'react'
import { BOOT_LINE_MS, BOOT_SESSION_KEY, prefersReducedMotion } from '../lib/motion'

function shouldShowBootLine(): boolean {
  if (typeof window === 'undefined') return false
  if (prefersReducedMotion()) return false
  try {
    return sessionStorage.getItem(BOOT_SESSION_KEY) !== '1'
  } catch {
    return true
  }
}

function finishBootLine() {
  try {
    sessionStorage.setItem(BOOT_SESSION_KEY, '1')
  } catch {
    /* session storage may be blocked */
  }
}

export function BootSurvey() {
  const [visible, setVisible] = useState(shouldShowBootLine)

  useEffect(() => {
    if (!visible) return
    const timer = window.setTimeout(() => {
      finishBootLine()
      setVisible(false)
    }, BOOT_LINE_MS + 80)
    return () => window.clearTimeout(timer)
  }, [visible])

  if (!visible) return null

  return (
    <div className="boot-survey" aria-hidden="true">
      <span
        className="boot-survey-line"
        onAnimationEnd={() => {
          finishBootLine()
          setVisible(false)
        }}
      />
    </div>
  )
}
