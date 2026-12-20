'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { CalendarDays, CloudSun, HeartHandshake, Home, Link2, MapPin } from 'lucide-react'
import ThemeMenu from '@/components/ThemeMenu'
import { useWeather } from '@/app/hooks/useWeather'

export const siteNavItems = [
  { href: '/', label: 'Home', Icon: Home },
  { href: '/prayer-times', label: 'Prayer times', Icon: CalendarDays },
  { href: '/resources', label: 'Resources', Icon: Link2 },
  { href: '/donate', label: 'Donate', Icon: HeartHandshake },
  { href: '/contact', label: 'Contact', Icon: MapPin },
] as const

export default function NavBar() {
  const pathname = usePathname()
  const { weather } = useWeather()

  return (
    <header className="site-header">
      <div className="site-header-inner">
        <Link href="/" className="site-brand">
          <span className="site-brand-mark" aria-hidden="true">
            <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M7 26V16h20v10M9 16c0-5 5-6 8-11 3 5 8 6 8 11M17 5V2M14 26v-6q3-5 6 0v6M3 26V9M1 10h4M3 9V5M1 26h28" /></svg>
          </span>
          <span>Al-Judi Masjid</span>
        </Link>
        <nav className="site-nav" aria-label="Main navigation">
          {siteNavItems.map(({ href, label, Icon }) => (
            <Link key={href} href={href} aria-current={pathname === href ? 'page' : undefined}>
              <Icon size={19} aria-hidden="true" /><span>{label}</span>
            </Link>
          ))}
        </nav>
        <div className="site-header-tools">
          {weather && <span className="site-weather" title={weather.condition}><CloudSun size={19} aria-hidden="true" />{Math.round(weather.temp)}°C</span>}
          <Link className="site-display-link" href="/display/">Display <span aria-hidden="true">↗</span></Link>
          <ThemeMenu buttonClassName="site-theme-toggle" />
        </div>
      </div>
    </header>
  )
}
