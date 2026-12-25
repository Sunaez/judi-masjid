'use client'

import ErrorPage from '@/components/ErrorPage'

/** For failures in the site's own header or layout, which (site)/error.tsx can't catch. */
export default function ThemedError({ error }: { error: Error & { digest?: string } }) {
  return <ErrorPage error={error} message="Sorry, this page couldn't be shown. Please try again." home={{ href: '/', label: 'Go to the home page' }} />
}
