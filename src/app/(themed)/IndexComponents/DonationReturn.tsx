'use client'

import { Dialog, DialogPanel, DialogTitle } from '@headlessui/react'
import { CheckCircle2, Clock3, Loader2, X } from 'lucide-react'
import { useEffect, useState } from 'react'

import { CHECKOUT_SESSION_ID, type DonationPaymentState } from '@/lib/donations'

const CHECK_TIMEOUT_MS = 15_000

type State = 'checking' | 'unchecked' | Exclude<DonationPaymentState, 'unpaid'>

const MESSAGES = {
  checking: {
    icon: Loader2,
    label: 'One moment',
    title: 'Checking your donation',
    text: 'This only takes a few seconds.',
  },
  paid: {
    icon: CheckCircle2,
    label: 'Donation received',
    title: 'Jazakallah khair for your donation',
    text: 'May Allah accept it from you and place barakah in your giving. Your support helps Al-Judi Masjid continue serving the community.',
  },
  processing: {
    icon: Clock3,
    label: 'Donation on its way',
    title: 'Your donation is being processed',
    text: 'Your bank can take a few days to send it. There is nothing more for you to do. May Allah accept it from you.',
  },
  unchecked: {
    icon: Clock3,
    label: 'Not confirmed yet',
    title: 'We could not check your donation',
    text: 'If you finished paying, your donation is not affected and you do not need to pay again. Your bank or card statement will show it.',
  },
} as const

/**
 * Shown when Stripe sends a donor back to ?donation=success&session_id=…. Anyone can type that
 * address, so the site only says thank you once Stripe confirms that the payment was made.
 */
export default function DonationReturn({ sessionId, onClose }: { sessionId: string; onClose: () => void }) {
  const [state, setState] = useState<State>('checking')
  const isPossible = CHECKOUT_SESSION_ID.test(sessionId)

  useEffect(() => {
    if (!isPossible) {
      onClose()
      return
    }
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(new Error('timeout')), CHECK_TIMEOUT_MS)
    let isCurrent = true

    fetch(`/api/stripe/checkout-session?session_id=${encodeURIComponent(sessionId)}`, { signal: controller.signal })
      .then(async response => {
        if (response.status === 404) return 'unpaid' as const
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        return ((await response.json()) as { state: DonationPaymentState }).state
      })
      .then(
        payment => {
          if (!isCurrent) return
          if (payment === 'unpaid') onClose()
          else setState(payment)
        },
        error => {
          if (!isCurrent) return
          console.error('Could not check the donation:', error)
          setState('unchecked')
        }
      )
      .finally(() => clearTimeout(timeout))

    return () => {
      isCurrent = false
      clearTimeout(timeout)
      controller.abort()
    }
  }, [sessionId, isPossible, onClose])

  if (!isPossible) return null
  const { icon: Icon, label, title, text } = MESSAGES[state]

  return (
    <Dialog open onClose={onClose} className="public-theme relative z-50">
      <div className="fixed inset-0 bg-[var(--overlay-darkest)]" aria-hidden="true" />
      <div className="fixed inset-0 flex items-center justify-center overflow-y-auto px-4 py-8">
        <DialogPanel
          className="relative w-full max-w-lg rounded-lg border border-[var(--border-color)] bg-[var(--background-end)] p-6 text-[var(--text-color)] shadow-2xl md:p-8"
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="Close donation message"
            className="absolute right-4 top-4 inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border-color)] bg-[var(--background-end)] text-[var(--accent-color)] transition hover:-translate-y-0.5 hover:shadow-md"
          >
            <X className="h-5 w-5" />
          </button>

          <span className="inline-flex h-14 w-14 items-center justify-center rounded-md bg-[var(--accent-color)] text-[var(--background-end)]">
            <Icon className={`h-7 w-7 ${state === 'checking' ? 'motion-safe:animate-spin' : ''}`} aria-hidden="true" />
          </span>

          <div role="status">
            <p className="mt-5 text-sm font-semibold uppercase tracking-[0.18em] text-[var(--text-muted)]">
              {label}
            </p>
            <DialogTitle className="mt-2 pr-10 text-2xl font-bold leading-tight text-[var(--accent-color)] md:text-3xl">
              {title}
            </DialogTitle>
            <p className="mt-4 leading-7">{text}</p>
          </div>
        </DialogPanel>
      </div>
    </Dialog>
  )
}
