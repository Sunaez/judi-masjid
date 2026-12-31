'use client'

import type { ReactNode } from 'react'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { onIdTokenChanged, signOut } from 'firebase/auth'
import { CalendarClock, CalendarDays, Globe, Image as ImageIcon, LogOut, MessagesSquare, Settings, Tv } from 'lucide-react'
import ThemeMenu from '@/components/ThemeMenu'
import { auth } from '@/lib/firebase'
import AdminBrand from './AdminBrand'

const HOME = '/admin/dashboard'
const PAGES = [
  { href: HOME, label: 'Today', Icon: CalendarDays },
  { href: `${HOME}/prayer-times-editor`, label: 'Prayer times', Icon: CalendarClock },
  { href: `${HOME}/timetables`, label: 'Timetables', Icon: ImageIcon },
  { href: `${HOME}/messages`, label: 'Messages', Icon: MessagesSquare },
  { href: `${HOME}/settings`, label: 'Settings', Icon: Settings },
]

/** The frame around every admin page: a menu at the side, or along the bottom on a phone. */
export default function AdminShell({ children }: { children: ReactNode }) {
  const router = useRouter()
  const pathname = usePathname() ?? ''
  const [email, setEmail] = useState('')
  const [signingOut, setSigningOut] = useState(false)
  const [error, setError] = useState(false)
  useEffect(() => onIdTokenChanged(auth, user => setEmail(user?.email ?? '')), [])

  const handleSignOut = async () => {
    setSigningOut(true)
    setError(false)
    try {
      await signOut(auth)
      router.replace('/')
      router.refresh()
    } catch {
      setError(true)
      setSigningOut(false)
    }
  }

  const isCurrent = (href: string) => pathname === href || (href !== HOME && pathname.startsWith(`${href}/`))
  return (
    <div className="admin-shell">
      <a className="admin-skip-link" href="#admin-main">Skip to content</a>
      <header className="admin-side">
        <AdminBrand href={HOME} />
        <nav className="admin-menu" aria-label="Admin pages">
          {PAGES.map(({ href, label, Icon }) => (
            <Link key={href} href={href} aria-current={isCurrent(href) ? 'page' : undefined}><Icon size={19} aria-hidden="true" /><span>{label}</span></Link>
          ))}
        </nav>
        <div className="admin-side-tools">
          <a href="/display/" target="_blank" rel="noopener noreferrer"><Tv size={17} aria-hidden="true" /><span>TV display</span><span className="sr-only"> (opens in a new tab)</span></a>
          <Link href="/"><Globe size={17} aria-hidden="true" /><span>Website</span></Link>
          <button type="button" disabled={signingOut} onClick={handleSignOut} title={email || undefined}><LogOut size={17} aria-hidden="true" /><span>{signingOut ? 'Signing out…' : 'Sign out'}</span></button>
          <ThemeMenu buttonClassName="admin-theme-button" />
          {error && <p role="alert">Could not sign out. Please try again.</p>}
        </div>
      </header>
      <div className="admin-content">{children}</div>
    </div>
  )
}
