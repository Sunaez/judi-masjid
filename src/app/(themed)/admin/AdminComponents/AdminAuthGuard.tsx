'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { onIdTokenChanged, type User } from 'firebase/auth'

import { auth } from '@/lib/firebase'
import { AdminAccessError, ensureAdminAccess } from '@/lib/adminClient'

const AUTH_CHECK_TIMEOUT_MS = 10000

export default function AdminAuthGuard({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const [user, setUser] = useState<User | null>(null)
  const [checkingAuth, setCheckingAuth] = useState(true)
  const [checkFailed, setCheckFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let didResolve = false
    let isMounted = true

    const redirectToLogin = () => {
      if (typeof window === 'undefined') return

      const nextUrl = `${pathname}${window.location.search}`
      const loginUrl = `/admin?redirect=${encodeURIComponent(nextUrl)}`
      window.location.replace(loginUrl)
    }

    const timeoutId = window.setTimeout(() => {
      if (!didResolve) {
        redirectToLogin()
      }
    }, AUTH_CHECK_TIMEOUT_MS)

    let unsubscribe = () => {}

    try {
      unsubscribe = onIdTokenChanged(
        auth,
        async nextUser => {
          didResolve = true
          window.clearTimeout(timeoutId)

          if (!nextUser) {
            setUser(null)
            setCheckingAuth(true)
            redirectToLogin()
            return
          }

          try {
            await ensureAdminAccess(nextUser)

            if (!isMounted) return

            setUser(nextUser)
            setCheckingAuth(false)
            setCheckFailed(false)
          } catch (error) {
            console.error('Failed to verify admin session:', error)
            // A lost connection doesn't make someone a stranger: keep them signed in and let them retry.
            if (error instanceof AdminAccessError && error.code === 'ADMIN_CHECK_FAILED') {
              if (isMounted) setCheckFailed(true)
              return
            }
            // Signed out by the login page, which also says why.
            redirectToLogin()
          }
        },
        error => {
          didResolve = true
          window.clearTimeout(timeoutId)
          console.error('Failed to verify admin session:', error)
          redirectToLogin()
        }
      )
    } catch (error) {
      didResolve = true
      window.clearTimeout(timeoutId)
      console.error('Failed to start admin auth guard:', error)
      redirectToLogin()
    }

    return () => {
      isMounted = false
      window.clearTimeout(timeoutId)
      unsubscribe()
    }
  }, [pathname, attempt])

  if (checkFailed && (checkingAuth || !user)) {
    return (
      <div className="flex min-h-screen items-center justify-center px-4 text-center" role="alert">
        <div className="aero-panel p-8">
          <p className="text-lg font-semibold text-[var(--accent-color)]">
            Your admin access could not be checked
          </p>
          <p className="mt-2 text-sm text-[var(--text-muted)]">Check your internet connection, then try again.</p>
          <button
            type="button"
            className="aero-button mt-6"
            onClick={() => {
              setCheckFailed(false)
              setAttempt(count => count + 1)
            }}
          >
            Try again
          </button>
        </div>
      </div>
    )
  }

  if (checkingAuth || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center px-4 text-center" role="status">
        <div className="aero-panel p-8">
          <p className="text-lg font-semibold text-[var(--accent-color)]">
            Checking secure admin access...
          </p>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            You will be sent to the admin login page if your session has expired.
          </p>
        </div>
      </div>
    )
  }

  return <>{children}</>
}
