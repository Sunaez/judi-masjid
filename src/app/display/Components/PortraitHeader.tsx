'use client'

import { useEffect, useState } from 'react'
import { ISLAMIC_CALENDAR_LOCALE } from '@/lib/islamicDate'
import { MOSQUE_TIME_ZONE } from '@/lib/mosqueClock'
import { SITE_NAME } from '@/lib/site'

/** The masjid's name, the date and a clock along the top of a screen turned on its side. */
export default function PortraitHeader() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])

  const date = now.toLocaleDateString('en-GB', { timeZone: MOSQUE_TIME_ZONE, weekday: 'long', day: 'numeric', month: 'long' })
  const hijri = new Intl.DateTimeFormat(ISLAMIC_CALENDAR_LOCALE, { timeZone: MOSQUE_TIME_ZONE, day: 'numeric', month: 'long', year: 'numeric' }).format(now)
  const time = now.toLocaleTimeString('en-GB', { timeZone: MOSQUE_TIME_ZONE, hour: '2-digit', minute: '2-digit' })

  return (
    <header className="portrait-header">
      <div>
        <p className="portrait-header-name">{SITE_NAME}</p>
        <p className="portrait-header-date">{date}</p>
        <p className="portrait-header-hijri">{hijri}</p>
      </div>
      <p className="portrait-header-clock">{time}</p>
    </header>
  )
}
