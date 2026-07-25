type Props = {
  size?: number
}

export default function ZenithLogo({ size = 28 }: Props) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 72 72"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Zenith logo"
      role="img"
    >
      <defs>
        <linearGradient id="logo-grad-l" x1="8" y1="58" x2="30" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#4a9eff" />
          <stop offset="100%" stopColor="#00d4aa" />
        </linearGradient>
        <linearGradient id="logo-grad-r" x1="64" y1="58" x2="42" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#4a9eff" />
          <stop offset="100%" stopColor="#00d4aa" />
        </linearGradient>
        <filter id="logo-glow" x="-100%" y="-100%" width="300%" height="300%">
          <feGaussianBlur stdDeviation="2.6" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Two ridgelines that don't quite meet — the gap at the summit is the zenith point */}
      <path d="M8 58 L31 19" stroke="url(#logo-grad-l)" strokeWidth="2.8" strokeLinecap="round" fill="none" />
      <path d="M64 58 L41 19" stroke="url(#logo-grad-r)" strokeWidth="2.8" strokeLinecap="round" fill="none" />

      {/* Light filling the gap */}
      <circle cx="36" cy="16" r="4.2" fill="#ffffff" filter="url(#logo-glow)" />
    </svg>
  )
}
