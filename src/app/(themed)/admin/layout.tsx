import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import './admin.css'

// Robots.txt also disallows /admin, but a disallowed URL can still be indexed from outside links.
export const metadata: Metadata = { title: 'Admin', robots: { index: false, follow: false } }

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <div className="public-theme admin-site">{children}</div>
}
