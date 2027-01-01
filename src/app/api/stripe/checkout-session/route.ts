import { NextRequest, NextResponse } from 'next/server'
import Stripe from 'stripe'

import {
  DONATION_RANGE,
  isDonationFrequency,
  toDonationAmountInPence,
  type DonationPaymentState,
} from '@/lib/donations'
import { createRateLimit, visitorAddress } from '@/lib/server/rateLimit'

export const runtime = 'nodejs'

type DonationPaymentMethodType = Extract<
  Stripe.Checkout.SessionCreateParams.PaymentMethodType,
  'card' | 'link' | 'paypal'
>

const DONATION_PRODUCT_NAME = 'Donation to Al Judi Masjid'
const DONATION_PRODUCT_DESCRIPTION = 'Supporting Al Judi Masjid'
const supportedDonationPaymentMethodTypes = new Set<DonationPaymentMethodType>([
  'card',
  'link',
  'paypal',
] satisfies DonationPaymentMethodType[])
const stripeSecretKey = process.env.STRIPE_SECRET_KEY
const stripe = stripeSecretKey ? new Stripe(stripeSecretKey) : null

// Generous, because everyone on the masjid's Wi-Fi shares one address during an appeal.
const rateLimit = createRateLimit({ limit: 40, windowMs: 60_000 })

const UNAVAILABLE_MESSAGE =
  'Online donations are not available right now. Please try again later or contact the masjid.'
const CHECKOUT_SESSION_ID = /^cs_(?:test|live)_[A-Za-z0-9]{1,200}$/

function refuseIfTooMany(request: NextRequest) {
  const retryAfter = rateLimit.check(visitorAddress(request.headers))
  if (retryAfter === null) return null

  return NextResponse.json(
    { error: 'Too many attempts. Please wait a minute, then try again.' },
    { status: 429, headers: { 'Retry-After': String(retryAfter) } }
  )
}

function getBaseUrl(request: NextRequest) {
  const configuredUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim()

  if (configuredUrl) {
    return configuredUrl.replace(/\/$/, '')
  }

  // Only this site's own address: Stripe sends the donor back to it.
  const origin = request.headers.get('origin')

  if (origin && URL.canParse(origin) && new URL(origin).host === request.headers.get('host')) {
    return origin
  }

  return new URL(request.url).origin
}

function isDonationPaymentMethodType(type: string): type is DonationPaymentMethodType {
  return supportedDonationPaymentMethodTypes.has(type as DonationPaymentMethodType)
}

function getConfiguredPaymentMethodTypes() {
  const configuredTypes = process.env.STRIPE_DONATION_PAYMENT_METHOD_TYPES?.trim()

  if (!configuredTypes) {
    return null
  }

  const paymentMethodTypes = configuredTypes
    .split(',')
    .map(type => type.trim().toLowerCase())
    .filter(isDonationPaymentMethodType)

  return paymentMethodTypes.length > 0
    ? Array.from(new Set(paymentMethodTypes))
    : null
}

/**
 * Whether the payment behind a Checkout session went through, for the thank-you message. Says
 * nothing else about it: no name, email or amount.
 */
export async function GET(request: NextRequest) {
  const refusal = refuseIfTooMany(request)
  if (refusal) return refusal

  const sessionId = request.nextUrl.searchParams.get('session_id') ?? ''
  if (!CHECKOUT_SESSION_ID.test(sessionId)) {
    return NextResponse.json({ error: 'Unknown donation.' }, { status: 404 })
  }
  if (!stripe) {
    return NextResponse.json({ error: UNAVAILABLE_MESSAGE }, { status: 503 })
  }

  try {
    const session = await stripe.checkout.sessions.retrieve(sessionId)
    const state: DonationPaymentState =
      session.status !== 'complete' ? 'unpaid'
      // Some ways to pay, such as a bank debit, take days to arrive.
      : session.payment_status === 'unpaid' ? 'processing'
      : 'paid'
    return NextResponse.json({ state }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    if (error instanceof Stripe.errors.StripeError && error.code === 'resource_missing') {
      return NextResponse.json({ error: 'Unknown donation.' }, { status: 404 })
    }
    console.error('[stripe] Failed to check a donation:', error)
    return NextResponse.json({ error: UNAVAILABLE_MESSAGE }, { status: 503 })
  }
}

export async function POST(request: NextRequest) {
  const refusal = refuseIfTooMany(request)
  if (refusal) return refusal

  if (!stripe) {
    // What is wrong is for the logs; a donor can do nothing with it.
    console.error('[stripe] Donations are off: STRIPE_SECRET_KEY is not set.')
    return NextResponse.json({ error: UNAVAILABLE_MESSAGE }, { status: 503 })
  }

  let payload: unknown

  try {
    payload = await request.json()
  } catch {
    return NextResponse.json(
      { error: 'Invalid donation request.' },
      { status: 400 }
    )
  }

  const requestBody =
    payload && typeof payload === 'object'
      ? (payload as Record<string, unknown>)
      : {}
  const amountInPence = toDonationAmountInPence(requestBody.amount)
  const frequency = isDonationFrequency(requestBody.frequency)
    ? requestBody.frequency
    : 'once'

  if (!amountInPence) {
    return NextResponse.json(
      { error: `Choose a donation amount ${DONATION_RANGE}.` },
      { status: 400 }
    )
  }

  const baseUrl = getBaseUrl(request)
  const metadata = {
    frequency,
    productName: DONATION_PRODUCT_NAME,
  }
  const mode = frequency === 'monthly' ? 'subscription' : 'payment'
  const paymentMethodTypes = getConfiguredPaymentMethodTypes()
  const paymentMethodConfiguration =
    process.env.STRIPE_DONATION_PAYMENT_METHOD_CONFIGURATION?.trim()

  const sessionParams: Stripe.Checkout.SessionCreateParams = {
    mode,
    success_url: `${baseUrl}/donate?donation=success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${baseUrl}/donate?donation=cancelled`,
    billing_address_collection: 'auto',
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: 'gbp',
          unit_amount: amountInPence,
          product_data: {
            name: DONATION_PRODUCT_NAME,
            description: DONATION_PRODUCT_DESCRIPTION,
            metadata,
          },
          ...(frequency === 'monthly'
            ? { recurring: { interval: 'month' as const } }
            : {}),
        },
      },
    ],
    metadata,
    payment_method_options: {
      paypal: {
        preferred_locale: 'en-GB',
      },
    },
    custom_text: {
      submit: {
        message:
          'JazakAllahu khairan for supporting Al Judi Masjid.',
      },
    },
    ...(frequency === 'once'
      ? {
          payment_intent_data: {
            metadata,
          },
          submit_type: 'donate' as const,
        }
      : {
          subscription_data: {
            metadata,
          },
    }),
    // Two ways to choose the same thing: an explicit list wins over a dashboard configuration.
    ...(paymentMethodTypes
      ? { payment_method_types: paymentMethodTypes }
      : paymentMethodConfiguration
      ? { payment_method_configuration: paymentMethodConfiguration }
      : {}),
  }

  try {
    const session = await stripe.checkout.sessions.create(sessionParams)

    if (!session.url) {
      console.error('[stripe] Checkout session has no URL:', session.id)
      return NextResponse.json({ error: UNAVAILABLE_MESSAGE }, { status: 502 })
    }

    return NextResponse.json({ sessionId: session.id, url: session.url })
  } catch (error) {
    console.error('[stripe] Failed to create donation checkout session:', error)

    return NextResponse.json({ error: UNAVAILABLE_MESSAGE }, { status: 502 })
  }
}
