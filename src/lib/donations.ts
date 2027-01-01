export const MIN_DONATION_AMOUNT = 1
export const MAX_DONATION_AMOUNT = 100_000
/** Quick choices on the donation form, in pounds. */
export const DONATION_PRESETS = [10, 20, 50, 100] as const

export const formatPounds = (amount: number) => `£${amount.toLocaleString('en-GB')}`
export const DONATION_RANGE = `from ${formatPounds(MIN_DONATION_AMOUNT)} to ${formatPounds(MAX_DONATION_AMOUNT)}`

export const CHECKOUT_SESSION_ID = /^cs_(?:test|live)_[A-Za-z0-9]{1,200}$/

/** What Stripe says about a payment once the donor comes back. */
export type DonationPaymentState = 'paid' | 'processing' | 'unpaid'

export const donationFrequencyOptions = [
  { id: 'once', label: 'One-off' },
  { id: 'monthly', label: 'Monthly' },
] as const

export type DonationFrequency = (typeof donationFrequencyOptions)[number]['id']

export function isDonationFrequency(value: unknown): value is DonationFrequency {
  return donationFrequencyOptions.some(option => option.id === value)
}

export function sanitizeDonationAmountInput(value: string) {
  const cleaned = value.replace(/[^\d.]/g, '')
  const [wholeAmount, ...decimalParts] = cleaned.split('.')
  const decimals = decimalParts.join('').slice(0, 2)

  return decimalParts.length > 0 ? `${wholeAmount}.${decimals}` : wholeAmount
}

export function toDonationAmountInPence(amount: unknown) {
  const numericAmount =
    typeof amount === 'number' || typeof amount === 'string'
      ? Number(amount)
      : Number.NaN

  if (!Number.isFinite(numericAmount)) {
    return null
  }

  const roundedAmount = Math.round(numericAmount * 100) / 100

  if (
    roundedAmount < MIN_DONATION_AMOUNT ||
    roundedAmount > MAX_DONATION_AMOUNT
  ) {
    return null
  }

  return Math.round(roundedAmount * 100)
}
