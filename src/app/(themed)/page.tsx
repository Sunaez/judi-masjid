'use client'

import './home.css'

import dynamic from 'next/dynamic'
import { Dialog, DialogPanel, DialogTitle } from '@headlessui/react'
import { AnimatePresence } from 'motion/react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Building2,
  CheckCircle2,
  Mail,
  MapPin,
  Phone,
  X,
} from 'lucide-react'

import { usePrayerTimesContext } from '../display/context/PrayerTimesContext'
import EidSalahNotice from './IndexComponents/EidSalahNotice'
import NavBar, { type SiteSectionId } from './IndexComponents/NavBar'
import Welcome from './IndexComponents/Welcome'
import Feedback from './IndexComponents/Feedback'
import { SectionReveal, SectionTransition } from './IndexComponents/SectionMotion'
import PrayerTimesTable from './IndexComponents/PrayerTimeTable'
import PrayerTimeline from './IndexComponents/PrayerTimeline'

const EidLanternBackdrop = dynamic(() => import('@/components/EidLanternBackdrop'), {
  loading: () => null,
})

const EidMubarakIntro = dynamic(() => import('./IndexComponents/EidMubarakIntro'), {
  loading: () => null,
})

const UsefulLinks = dynamic(() => import('./IndexComponents/UsefulLinks'), {
  loading: () => <SectionLoadingState />,
})

const Footer = dynamic(() => import('./IndexComponents/Footer'), {
  loading: () => null,
})

const VerseOfTheDay = dynamic(() => import('./IndexComponents/VerseOfTheDay'), {
  loading: () => <SectionLoadingState />,
})

const DonationOptions = dynamic(() => import('./IndexComponents/DonationOptions'), {
  loading: () => <SectionLoadingState />,
})

const sectionIds = [
  'home',
  'prayer-timetable',
  'useful-links',
  'donate',
  'contact',
] satisfies SiteSectionId[]

function isSiteSectionId(value: string): value is SiteSectionId {
  return sectionIds.includes(value as SiteSectionId)
}

function getSectionFromLocation(): SiteSectionId {
  const hash = window.location.hash.replace('#', '')

  return isSiteSectionId(hash) ? hash : 'home'
}

function hasSuccessfulDonationReturn() {
  return new URLSearchParams(window.location.search).get('donation') === 'success'
}

function getSectionUrl(section: SiteSectionId) {
  const baseUrl = `${window.location.pathname}${window.location.search}`

  return section === 'home' ? baseUrl : `${baseUrl}#${section}`
}

function SectionLoadingState() {
  return (
    <div className="rounded-lg border border-[var(--secondary-color)] bg-[var(--background-end)] p-5 shadow-lg">
      <div className="h-5 w-32 animate-pulse rounded bg-[var(--skeleton-bg)]" />
      <div className="mt-4 h-24 animate-pulse rounded bg-[var(--skeleton-bg)]" />
    </div>
  )
}

function LazyOnVisible({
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

const contactCards = [
  {
    label: 'Visit',
    value: '298 Dudley Rd, Birmingham B18 4HL',
    href: 'https://maps.google.com/?q=298+Dudley+Rd+Birmingham+B18+4HL',
    Icon: MapPin,
  },
  {
    label: 'Sharia inquiries',
    value: '07734 155 096',
    href: 'tel:07734155096',
    Icon: Phone,
  },
  {
    label: 'Mosque email',
    value: 'judi@muslim.com',
    href: 'mailto:judi@muslim.com',
    Icon: Mail,
  },
]

function SectionShell({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string
  title: string
  children: ReactNode
}) {
  return (
    <section className="px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-7xl">
        <div className="mb-6">
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[var(--text-muted)]">
            {eyebrow}
          </p>
          <h1 className="mt-2 text-3xl font-bold leading-tight text-[var(--accent-color)] md:text-5xl">
            {title}
          </h1>
        </div>
        {children}
      </div>
    </section>
  )
}

function HomeSection() {
  return (
    <>
      <Welcome />

      <SectionReveal>
        <section id="home-prayers" tabIndex={-1} aria-label="Prayer times" className="home-prayer-overview">
          <div className="mx-auto grid max-w-7xl gap-6 lg:grid-cols-[minmax(340px,0.85fr)_minmax(0,1.2fr)] lg:items-stretch">
            <PrayerTimesTable />
            <div className="aero-panel home-timeline flex flex-col px-5 py-6 sm:px-8">
              <div className="home-section-heading"><h2>Prayer Timeline</h2></div>
              <PrayerTimeline />
            </div>
          </div>
        </section>
      </SectionReveal>

      <SectionReveal>
        <LazyOnVisible minHeight={320}><VerseOfTheDay /></LazyOnVisible>
      </SectionReveal>

      <SectionReveal>
        <section aria-label="Donate" className="px-4 pb-8 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <LazyOnVisible minHeight={480}><DonationOptions /></LazyOnVisible>
          </div>
        </section>
      </SectionReveal>

      <SectionReveal><Feedback /></SectionReveal>
    </>
  )
}

function PrayerTimetableSection() {
  return (
    <SectionShell eyebrow="Daily prayers" title="Prayer timetable">
      <div className="grid gap-6 xl:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
        <div className="rounded-lg border border-[var(--secondary-color)] bg-[var(--background-end)] p-4 shadow-lg">
          <PrayerTimesTable variant="inline" />
        </div>

        <div className="flex flex-col rounded-lg border border-[var(--secondary-color)] bg-[var(--background-end)] p-4 shadow-lg">
          <h2 className="text-xl font-semibold text-[var(--text-color)]">
            Prayer Timeline
          </h2>
          <PrayerTimeline />
        </div>
      </div>
    </SectionShell>
  )
}

function DonateSection() {
  return (
    <SectionShell eyebrow="Support the masjid" title="Donate">
      <DonationOptions variant="full" />
    </SectionShell>
  )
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

function ContactSection() {
  return (
    <SectionShell eyebrow="Contact" title="Get in touch with Al Judi Masjid">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="grid gap-4 md:grid-cols-3">
          {contactCards.map(({ label, value, href, Icon }) => (
            <a
              key={label}
              href={href}
              target={href.startsWith('http') ? '_blank' : undefined}
              rel={href.startsWith('http') ? 'noopener noreferrer' : undefined}
              className="group rounded-lg border border-[var(--secondary-color)] bg-[var(--background-end)] p-5 shadow-lg transition hover:-translate-y-0.5 hover:shadow-xl"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-md bg-[var(--accent-color)] text-[var(--background-end)]">
                <Icon className="h-5 w-5" />
              </span>
              <span className="mt-5 block text-sm font-semibold uppercase tracking-[0.16em] text-[var(--text-muted)]">
                {label}
              </span>
              <span className="mt-2 block text-lg font-bold leading-7 text-[var(--text-color)]">
                {value}
              </span>
            </a>
          ))}
        </div>

        <div className="rounded-lg border border-[var(--secondary-color)] bg-[var(--accent-color)] p-6 text-[var(--background-end)] shadow-lg">
          <Building2 className="h-10 w-10" />
          <h2 className="mt-4 text-2xl font-bold">Masjid contact</h2>
          <p className="mt-3 leading-7 opacity-85">
            For general masjid enquiries, prayer timetable questions, or community updates,
            contact the masjid directly.
          </p>
        </div>
      </div>
    </SectionShell>
  )
}

function renderSection(activeSection: SiteSectionId) {
  switch (activeSection) {
    case 'prayer-timetable':
      return <PrayerTimetableSection />
    case 'useful-links':
      return (
        <SectionShell eyebrow="Resources" title="Useful links">
          <UsefulLinks />
        </SectionShell>
      )
    case 'donate':
      return <DonateSection />
    case 'contact':
      return <ContactSection />
    case 'home':
    default:
      return <HomeSection />
  }
}

export default function HomePage() {
  const { isEid } = usePrayerTimesContext()
  const [activeSection, setActiveSection] = useState<SiteSectionId>('home')
  const [showDonationThankYou, setShowDonationThankYou] = useState(false)
  const previousSection = useRef(activeSection)

  useEffect(() => {
    if (previousSection.current === activeSection) return
    previousSection.current = activeSection
    document.getElementById('main-content')?.focus({ preventScroll: true })
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [activeSection])

  useEffect(() => {
    const syncSectionFromLocation = () => {
      if (hasSuccessfulDonationReturn()) {
        setActiveSection('home')
        setShowDonationThankYou(true)
        return
      }

      setActiveSection(getSectionFromLocation())
    }

    syncSectionFromLocation()
    window.addEventListener('hashchange', syncSectionFromLocation)
    window.addEventListener('popstate', syncSectionFromLocation)

    return () => {
      window.removeEventListener('hashchange', syncSectionFromLocation)
      window.removeEventListener('popstate', syncSectionFromLocation)
    }
  }, [])

  const handleCloseDonationThankYou = useCallback(() => {
    setShowDonationThankYou(false)
    setActiveSection('home')

    const url = new URL(window.location.href)
    url.searchParams.delete('donation')
    url.searchParams.delete('session_id')
    url.hash = ''

    window.history.replaceState(
      window.history.state,
      '',
      `${url.pathname}${url.search}${url.hash}`
    )
  }, [])

  useEffect(() => {
    if (!showDonationThankYou) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        handleCloseDonationThankYou()
      }
    }

    window.addEventListener('keydown', handleKeyDown)

    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [handleCloseDonationThankYou, showDonationThankYou])

  const handleSectionChange = (section: SiteSectionId) => {
    setActiveSection(section)

    const nextUrl = getSectionUrl(section)
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`

    if (currentUrl !== nextUrl) {
      window.history.pushState({ section }, '', nextUrl)
    }

    if (activeSection === section) {
      document.getElementById('main-content')?.focus({ preventScroll: true })
      window.scrollTo({ top: 0, behavior: 'auto' })
    }
  }

  return (
    <div className="public-theme home-site relative min-h-screen">
      <a className="site-skip-link" href="#main-content">Skip to content</a>
      {isEid && <EidMubarakIntro active />}
      {isEid && <EidLanternBackdrop className="opacity-75" />}

      <div className="relative z-10 flex min-h-screen flex-col">
        <NavBar activeSection={activeSection} onSectionChange={handleSectionChange} />
        <EidSalahNotice />

        <main id="main-content" tabIndex={-1} className="flex-1">
          <AnimatePresence mode="wait" initial={false}>
            <SectionTransition key={activeSection}>
              {renderSection(activeSection)}
            </SectionTransition>
          </AnimatePresence>
        </main>

        {showDonationThankYou && (
          <DonationThankYouOverlay onClose={handleCloseDonationThankYou} />
        )}

        {activeSection === 'home' && (
          <LazyOnVisible minHeight={260}>
            <Footer />
          </LazyOnVisible>
        )}
      </div>
    </div>
  )
}
