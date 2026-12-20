'use client'

import { useEffect, useRef, type ReactNode } from 'react'

/** Reveal once as content enters the viewport, without hiding server-rendered content. */
export function SectionReveal({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const element = ref.current
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (!element || preference.matches || !('IntersectionObserver' in window)) return
    if (element.getBoundingClientRect().top < window.innerHeight - 24) return

    element.dataset.reveal = 'pending'
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        element.dataset.reveal = 'visible'
        observer.disconnect()
      }
    }, { threshold: 0, rootMargin: '0px 0px -24px 0px' })
    observer.observe(element)

    const reveal = () => {
      element.dataset.reveal = 'visible'
      observer.disconnect()
    }
    preference.addEventListener('change', reveal)
    return () => {
      observer.disconnect()
      preference.removeEventListener('change', reveal)
      delete element.dataset.reveal
    }
  }, [])

  return (
    <div ref={ref} className="section-reveal" onFocusCapture={() => {
      if (ref.current) ref.current.dataset.reveal = 'visible'
    }}>{children}</div>
  )
}
