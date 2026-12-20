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
