interface LogoMarkProps {
  className?: string
  title?: string
}

export function LogoMark({ className, title = 'GeoPot' }: LogoMarkProps) {
  return (
    <svg className={className} viewBox="0 0 128 128" role="img" aria-label={title}>
      <path data-part="wall" fill="#d4a359" d="M58 9L6 116L58 116L51 66L64 38Z" />
      <path data-part="bed-1" fill="#f0d7a4" d="M69.5 37.8A78 78 0 0 0 90.1 58.47L83.9 67.56A89 89 0 0 1 64.26 49.29Z" />
      <path data-part="bed-2" fill="#f0d7a4" d="M61.68 54.83A94.5 94.5 0 0 0 105.65 84.15L102.35 94.64A105.5 105.5 0 0 1 56.63 65.72Z" />
      <path data-part="bed-3" fill="#f0d7a4" d="M57.71 74.63A111 111 0 0 0 123.52 104.5L122.48 115.45A122 122 0 0 1 60 90.99Z" />
      <path data-part="bed-4" fill="#f0d7a4" d="M61.06 98.58A127.5 127.5 0 0 0 96.96 116L63.5 116Z" />
    </svg>
  )
}
