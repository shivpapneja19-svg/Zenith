'use client'

import { motion, useReducedMotion } from 'framer-motion'

/**
 * Page transition: every route change re-mounts this template, so tab
 * switches fade + rise in with the same easing as the marketing site.
 */
export default function Template({ children }: { children: React.ReactNode }) {
  const reduced = useReducedMotion()

  if (reduced) return <>{children}</>

  return (
    <motion.div
      initial={{ opacity: 0, y: 10, scale: 0.995 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      className="flex-1 flex flex-col min-h-0"
    >
      {children}
    </motion.div>
  )
}
