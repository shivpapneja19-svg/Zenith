import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './data/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        page:    '#060a14',
        panel:   '#0a0e1a',
        card:    '#0d1220',
        hover:   '#111827',
        border:  '#1f2937',
        'border-hover': '#374151',
        gain:    '#10b981',
        loss:    '#ef4444',
        blue:    '#4a9eff',
        teal:    '#00d4aa',
        muted:   '#4b5563',
        subtle:  '#374151',
        dim:     '#6b7280',
        label:   '#9ca3af',
        body:    '#d1d5db',
        bright:  '#f9fafb',
      },
      fontFamily: {
        mono: ['"Fira Code"', '"SF Mono"', 'monospace'],
        sans: ['-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
      },
      transitionTimingFunction: {
        'slide': 'cubic-bezier(0.16, 1, 0.3, 1)',
      },
    },
  },
  plugins: [],
}

export default config
