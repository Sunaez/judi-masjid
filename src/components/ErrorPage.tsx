'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import StatusPage from './StatusPage'

/** Shared by the error.tsx files. Retrying reloads, which also picks up a newly deployed version. */
export default function ErrorPage({ error, message, home, embedded }: {
  error: Error & { digest?: string }
  message: string
  home: { href: string; label: string }
  embedded?: boolean
}) {
  useEffect(() => { console.error('[ErrorPage]', error) }, [error])
  return (
    <StatusPage title="Something went wrong" message={message} embedded={embedded}>
      <button type="button" className="aero-button" onClick={() => window.location.reload()}>Try again</button>
      <Link href={home.href} className="aero-button aero-button-secondary">{home.label}</Link>
    </StatusPage>
  )
}
