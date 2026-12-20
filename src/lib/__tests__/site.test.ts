import { SITE_DESCRIPTION, mosqueJsonLd } from '../site'

describe('Mosque structured data', () => {
  const data = mosqueJsonLd()

  it('describes the masjid as a schema.org Mosque with its address', () => {
    expect(data['@type']).toBe('Mosque')
    expect(data.address).toEqual({
      '@type': 'PostalAddress',
      streetAddress: '298 Dudley Road',
      addressLocality: 'Birmingham',
      postalCode: 'B18 4HL',
      addressCountry: 'GB',
    })
    expect(data.url).toBe('https://www.aljudi-masjid.co.uk/')
  })

  it('leaves out the phone number and coordinates until the masjid confirms them', () => {
    expect(data).not.toHaveProperty('telephone')
    expect(data).not.toHaveProperty('geo')
  })

  it('uses the public description, not the old kiosk one', () => {
    expect(SITE_DESCRIPTION).toMatch(/298 Dudley Road, Birmingham/)
    expect(SITE_DESCRIPTION).not.toMatch(/kiosk/i)
  })
})
