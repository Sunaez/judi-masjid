import type { Metadata } from 'next'
import Link from 'next/link'
import StatusPage from '@/components/StatusPage'
import { ThemeProvider } from './(themed)/ThemeProvider'

export const metadata: Metadata = { title: 'Page not found' }

export default function NotFound() {
  return (
    <ThemeProvider>
      <StatusPage title="Page not found" message="This page doesn't exist or has moved. The links below should help.">
        <Link href="/" className="aero-button">Go to the home page</Link>
        <Link href="/prayer-times" className="aero-button aero-button-secondary">See prayer times</Link>
      </StatusPage>
    </ThemeProvider>
  )
}
