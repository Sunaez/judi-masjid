import type { MetadataRoute } from 'next'

import { SITE_URL } from '@/lib/site'

// The admin and display layouts also send noindex, which keeps them out even if linked from elsewhere.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/admin', '/display', '/test-prayer-transition', '/api/'] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  }
}
