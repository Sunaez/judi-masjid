'use client'

import Link from 'next/link'
import { Home, Monitor } from 'lucide-react'
import ThemeMenu from '@/components/ThemeMenu'
import AdminBrand from './AdminBrand'

/** The bar above the sign-in page. Signed-in pages have AdminShell instead. */
export default function NavBar() {
  return (
    <header className="admin-header">
      <a className="admin-skip-link" href="#admin-main">Skip to content</a>
      <div className="admin-header-inner">
        <AdminBrand href="/admin" />
        <nav className="admin-nav" aria-label="Site">
          <Link href="/"><Home size={18} aria-hidden="true" /><span>Home</span></Link>
          <Link href="/display/"><Monitor size={18} aria-hidden="true" /><span>Display</span></Link>
        </nav>
        <div className="admin-header-tools"><ThemeMenu buttonClassName="admin-icon-button" /></div>
      </div>
    </header>
  )
}
