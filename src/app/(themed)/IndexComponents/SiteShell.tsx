'use client'

import '../home.css'

import dynamic from 'next/dynamic'
import { usePathname, useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'

import { usePrayerTimesContext } from '../../display/context/PrayerTimesContext'
import EidSalahNotice from './EidSalahNotice'
import LazyOnVisible from './LazyOnVisible'
import NavBar from './NavBar'

const EidLanternBackdrop = dynamic(() => import('@/components/EidLanternBackdrop'), {
  loading: () => null,
})

const EidMubarakIntro = dynamic(() => import('./EidMubarakIntro'), {
  loading: () => null,
})

const DonationReturn = dynamic(() => import('./DonationReturn'), {
  loading: () => null,
})

const Footer = dynamic(() => import('./Footer'), {
  loading: () => null,
})

/** The site used to be one page with #hash sections; keep old links and bookmarks working. */
export const LEGACY_HASH_ROUTES: Record<string, string> = {
  '#home': '/',
  '#prayer-timetable': '/prayer-times',
  '#useful-links': '/resources',
  '#donate': '/donate',
  '#contact': '/contact',
}

/** Header, notices, main landmark, donation thank-you and footer shared by every public page. */
export default function SiteShell({ children }: { children: ReactNode }) {
  const { isEid } = usePrayerTimesContext()
  const pathname = usePathname()
  const router = useRouter()
  /** Stripe's ID for the donation someone has just come back from. */
  const [donationSession, setDonationSession] = useState<string | null>(null)
  const previousPathname = useRef(pathname)

  // Old #section links (shared on WhatsApp, bookmarked) go to the matching page, on arrival
  // and when only the hash changes on the home page.
  useEffect(() => {
    if (pathname !== '/') return
    const redirectLegacyHash = () => {
      const target = LEGACY_HASH_ROUTES[window.location.hash]
      if (target && target !== '/') router.replace(`${target}${window.location.search}`)
    }
    redirectLegacyHash()
    window.addEventListener('hashchange', redirectLegacyHash)
    return () => window.removeEventListener('hashchange', redirectLegacyHash)
  }, [pathname, router])

  // Stripe returns to ?donation=success (on /donate now, on / for older sessions).
  useEffect(() => {
    const query = new URLSearchParams(window.location.search)
    if (query.get('donation') === 'success') setDonationSession(query.get('session_id') ?? '')
  }, [pathname])

  // Move focus to the new page's content after client-side navigation, as a full load would.
  useEffect(() => {
    if (previousPathname.current === pathname) return
    previousPathname.current = pathname
    document.getElementById('main-content')?.focus({ preventScroll: true })
  }, [pathname])

  const handleCloseDonation = useCallback(() => {
    setDonationSession(null)

    const url = new URL(window.location.href)
    url.searchParams.delete('donation')
    url.searchParams.delete('session_id')
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)
  }, [])

  return (
    <div className="public-theme home-site relative min-h-screen">
      <a className="site-skip-link" href="#main-content">Skip to content</a>
      {isEid && <EidMubarakIntro active />}
      {isEid && <EidLanternBackdrop className="opacity-75" />}

      <div className="relative z-10 flex min-h-screen flex-col">
        <NavBar />
        <EidSalahNotice />

        <main id="main-content" tabIndex={-1} className="flex-1">
          {children}
        </main>

        {donationSession !== null && (
          <DonationReturn sessionId={donationSession} onClose={handleCloseDonation} />
        )}

        {pathname === '/' && (
          <LazyOnVisible minHeight={260}>
            <Footer />
          </LazyOnVisible>
        )}
      </div>
    </div>
  )
}
