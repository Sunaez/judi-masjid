import { pageMetadata } from '../site'

describe('pageMetadata', () => {
  const metadata = pageMetadata({ title: 'Donate', description: 'Give securely.', path: '/donate' })

  it('sets a canonical URL and matching share tags', () => {
    expect(metadata.alternates.canonical).toBe('/donate')
    expect(metadata.openGraph).toMatchObject({ url: '/donate', title: 'Donate · Al-Judi Masjid', locale: 'en_GB', siteName: 'Al-Judi Masjid' })
    expect(metadata.twitter).toMatchObject({ card: 'summary_large_image', title: 'Donate · Al-Judi Masjid' })
  })

  it('keeps the share image, which a page-level openGraph would otherwise drop', () => {
    expect(metadata.openGraph.images[0]).toMatchObject({ url: '/opengraph-image', width: 1200, height: 630 })
    expect(metadata.twitter.images[0]).toMatchObject({ url: '/opengraph-image' })
  })

  it('uses an absolute title as-is for the home page', () => {
    expect(pageMetadata({ title: { absolute: 'Al-Judi Masjid · Dudley Road' }, description: 'x', path: '/' }).openGraph.title)
      .toBe('Al-Judi Masjid · Dudley Road')
  })
})
