import type { MetadataRoute } from 'next'

import { SITE_URL } from '@/lib/site'

// The public pages. Admin, the kiosk display and test pages are left out (see robots.ts).
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { path: '/', changeFrequency: 'daily' as const, priority: 1 },
    { path: '/prayer-times', changeFrequency: 'daily' as const, priority: 0.9 },
    { path: '/donate', changeFrequency: 'monthly' as const, priority: 0.7 },
    { path: '/contact', changeFrequency: 'yearly' as const, priority: 0.6 },
    { path: '/resources', changeFrequency: 'monthly' as const, priority: 0.4 },
  ].map(({ path, ...rest }) => ({ url: `${SITE_URL}${path === '/' ? '/' : path}`, ...rest }))
}
