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
        <linearGradient id="logo-grad" x1="0" y1="0" x2="72" y2="72" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#00d4aa" />
          <stop offset="100%" stopColor="#4a9eff" />
        </linearGradient>
        <filter id="logo-glow" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="1.8" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Constellation lines */}
      <line x1="16" y1="18" x2="56" y2="18" stroke="url(#logo-grad)" strokeWidth="2.5" opacity="0.9" />
      <line x1="56" y1="18" x2="16" y2="54" stroke="url(#logo-grad)" strokeWidth="2.5" opacity="0.9" />
      <line x1="16" y1="54" x2="36" y2="54" stroke="url(#logo-grad)" strokeWidth="2.5" opacity="0.9" />
      <line x1="36" y1="54" x2="56" y2="54" stroke="url(#logo-grad)" strokeWidth="2.5" opacity="0.9" />

      {/* Star nodes */}
      <circle cx="16" cy="18" r="2.5" fill="#00d4aa" opacity="0.7" filter="url(#logo-glow)" />
      <circle cx="36" cy="18" r="4.5" fill="#00d4aa" filter="url(#logo-glow)" />
      <circle cx="36" cy="18" r="2" fill="white" />
      <circle cx="56" cy="18" r="3.5" fill="#00d4aa" opacity="0.9" filter="url(#logo-glow)" />
      <circle cx="16" cy="54" r="3.5" fill="#4a9eff" opacity="0.9" filter="url(#logo-glow)" />
      <circle cx="36" cy="54" r="2.5" fill="#4a9eff" opacity="0.7" filter="url(#logo-glow)" />
      <circle cx="56" cy="54" r="4.5" fill="#4a9eff" filter="url(#logo-glow)" />
      <circle cx="56" cy="54" r="2" fill="white" />

      {/* Mid node on diagonal */}
      <circle cx="36" cy="36" r="2" fill="#6b7280" opacity="0.5" />

      {/* Background star dust */}
      <circle cx="28" cy="32" r="0.8" fill="#374151" />
      <circle cx="48" cy="28" r="0.8" fill="#374151" />
      <circle cx="22" cy="44" r="0.8" fill="#374151" />
    </svg>
  )
}
