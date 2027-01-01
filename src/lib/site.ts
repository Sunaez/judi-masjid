// Facts about the masjid used in page metadata, link previews and structured data.
// Keep this the single source so search results, WhatsApp previews and the schema agree.

/** Canonical origin. Set NEXT_PUBLIC_SITE_URL to override (e.g. for a staging deploy). */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.aljudi-masjid.co.uk').replace(/\/+$/, '')

export const SITE_NAME = 'Al-Judi Masjid'

export const SITE_DESCRIPTION =
  "Al-Judi Masjid, 298 Dudley Road, Birmingham. Daily prayer and Jumu'ah times, donations and contact."

export const SITE_ADDRESS = {
  streetAddress: '298 Dudley Road',
  addressLocality: 'Birmingham',
  postalCode: 'B18 4HL',
  addressCountry: 'GB',
} as const

export const SITE_EMAIL = 'judi@muslim.com'

/** Feedback form. public/feedback-form-qr.svg is this address as a QR code: change both together. */
export const FEEDBACK_FORM_URL = 'https://forms.gle/o2PUq1vq3QDomWKk9'

export const SITE_MAP_URL = 'https://maps.google.com/?q=298+Dudley+Rd+Birmingham+B18+4HL'

/**
 * schema.org Mosque markup for Google's local results.
 * Deliberately left out until the masjid confirms them (see docs/PLAN-public-site-improvements.md):
 * `telephone` (the only listed number is for Sharia inquiries) and `geo` (it must be the entrance,
 * not the postcode centre).
 */
export function mosqueJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Mosque',
    '@id': `${SITE_URL}/#mosque`,
    name: SITE_NAME,
    alternateName: 'Al Judi Masjid',
    description: SITE_DESCRIPTION,
    url: `${SITE_URL}/`,
    image: `${SITE_URL}/opengraph-image`,
    email: SITE_EMAIL,
    hasMap: SITE_MAP_URL,
    address: { '@type': 'PostalAddress', ...SITE_ADDRESS },
  }
}

/**
 * Per-page metadata. Next replaces (doesn't merge) a parent's `openGraph`/`twitter` objects,
 * so each page repeats the shared fields. The share image comes from src/app/opengraph-image.tsx.
 */
/** The generated share card (src/app/opengraph-image.tsx), for pages that set their own openGraph. */
const SHARE_IMAGE = {
  url: '/opengraph-image',
  width: 1200,
  height: 630,
  alt: `${SITE_NAME}, ${SITE_ADDRESS.streetAddress}, ${SITE_ADDRESS.addressLocality}`,
}

export function pageMetadata({
  title,
  description,
  path,
}: {
  /** Page title; the root template appends " · Al-Judi Masjid". Use `{ absolute }` for the home page. */
  title: string | { absolute: string }
  description: string
  path: string
}) {
  const shareTitle = typeof title === 'string' ? `${title} · ${SITE_NAME}` : title.absolute
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: 'website' as const,
      locale: 'en_GB',
      siteName: SITE_NAME,
      title: shareTitle,
      description,
      url: path,
      // A page's openGraph replaces the parent's, file-based image included, so name it here.
      images: [SHARE_IMAGE],
    },
    twitter: { card: 'summary_large_image' as const, title: shareTitle, description, images: [SHARE_IMAGE] },
  }
}
