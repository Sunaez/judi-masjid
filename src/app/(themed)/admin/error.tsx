'use client'

import ErrorPage from '@/components/ErrorPage'

export default function AdminError({ error }: { error: Error & { digest?: string } }) {
  return <ErrorPage error={error} message="This admin page couldn't be shown. Anything you already saved is safe; changes you hadn't saved are lost." home={{ href: '/admin/dashboard', label: 'Go to the admin home page' }} />
}
