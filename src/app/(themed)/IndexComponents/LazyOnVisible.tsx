'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'

export function SectionLoadingState() {
  return (
    <div className="rounded-lg border border-[var(--secondary-color)] bg-[var(--background-end)] p-5 shadow-lg">
      <div className="h-5 w-32 animate-pulse rounded bg-[var(--skeleton-bg)]" />
      <div className="mt-4 h-24 animate-pulse rounded bg-[var(--skeleton-bg)]" />
    </div>
  )
}

/** Render children only once they are about to scroll into view. */
export default function LazyOnVisible({
  children,
  minHeight = 0,
  rootMargin = '720px',
}: {
  children: ReactNode
  minHeight?: number
  rootMargin?: string
}) {
  const markerRef = useRef<HTMLDivElement>(null)
  const [shouldRender, setShouldRender] = useState(false)

  useEffect(() => {
    if (shouldRender) return

    const marker = markerRef.current
    if (!marker) return

    if (!('IntersectionObserver' in window)) {
      const timeoutId = globalThis.setTimeout(() => setShouldRender(true), 600)
      return () => globalThis.clearTimeout(timeoutId)
    }

    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(entry => entry.isIntersecting)) {
          setShouldRender(true)
          observer.disconnect()
        }
      },
      { rootMargin }
    )

    observer.observe(marker)
    return () => observer.disconnect()
  }, [rootMargin, shouldRender])

  return (
    <div ref={markerRef} style={!shouldRender && minHeight ? { minHeight } : undefined}>
      {shouldRender ? children : null}
    </div>
  )
}
