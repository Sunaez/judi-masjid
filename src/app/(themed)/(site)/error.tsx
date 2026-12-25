'use client'

import ErrorPage from '@/components/ErrorPage'

/** Shown inside the site's header and navigation, which keep working. */
export default function SiteError({ error }: { error: Error & { digest?: string } }) {
  return <ErrorPage embedded error={error} message="Sorry, this page couldn't be shown. Please try again." home={{ href: '/', label: 'Go to the home page' }} />
}
