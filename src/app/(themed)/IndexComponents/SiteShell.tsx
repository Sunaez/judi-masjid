'use client'

import '../home.css'

import dynamic from 'next/dynamic'
import { usePathname, useRouter } from 'next/navigation'
import { Dialog, DialogPanel, DialogTitle } from '@headlessui/react'
import { CheckCircle2, X } from 'lucide-react'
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

function DonationThankYouOverlay({ onClose }: { onClose: () => void }) {
  return (
    <Dialog open onClose={onClose} className="public-theme relative z-50">
      <div className="fixed inset-0 bg-[var(--overlay-darkest)]" aria-hidden="true" />
      <div className="fixed inset-0 flex items-center justify-center overflow-y-auto px-4 py-8">
        <DialogPanel
          className="relative w-full max-w-lg rounded-lg border border-[var(--secondary-color)] bg-[var(--background-end)] p-6 text-[var(--text-color)] shadow-2xl md:p-8"
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="Close donation thank you message"
            className="absolute right-4 top-4 inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--secondary-color)] bg-[var(--background-end)] text-[var(--accent-color)] transition hover:-translate-y-0.5 hover:shadow-md"
          >
            <X className="h-5 w-5" />
          </button>

          <span className="inline-flex h-14 w-14 items-center justify-center rounded-md bg-[var(--accent-color)] text-[var(--background-end)]">
            <CheckCircle2 className="h-7 w-7" />
          </span>

          <p className="mt-5 text-sm font-semibold uppercase tracking-[0.18em] text-[var(--text-muted)]">
            Donation received
          </p>
          <DialogTitle
            id="donation-thank-you-title"
            className="mt-2 pr-10 text-2xl font-bold leading-tight text-[var(--accent-color)] md:text-3xl"
          >
            Jazakallah khair for your donation
          </DialogTitle>
          <p className="mt-4 leading-7 text-[var(--text-color)]">
            May Allah accept it from you and place barakah in your giving. Your
            support helps Al Judi Masjid continue serving the community.
          </p>
        </DialogPanel>
      </div>
    </Dialog>
  )
}

/** Header, notices, main landmark, donation thank-you and footer shared by every public page. */
export default function SiteShell({ children }: { children: ReactNode }) {
  const { isEid } = usePrayerTimesContext()
  const pathname = usePathname()
  const router = useRouter()
  const [showDonationThankYou, setShowDonationThankYou] = useState(false)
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
    if (new URLSearchParams(window.location.search).get('donation') === 'success') {
      setShowDonationThankYou(true)
    }
  }, [pathname])

  // Move focus to the new page's content after client-side navigation, as a full load would.
  useEffect(() => {
    if (previousPathname.current === pathname) return
    previousPathname.current = pathname
    document.getElementById('main-content')?.focus({ preventScroll: true })
  }, [pathname])

  const handleCloseDonationThankYou = useCallback(() => {
    setShowDonationThankYou(false)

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

        {showDonationThankYou && (
          <DonationThankYouOverlay onClose={handleCloseDonationThankYou} />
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
