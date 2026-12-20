import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ImageResponse } from 'next/og'

import { SITE_ADDRESS, SITE_NAME } from '@/lib/site'

// Link preview card (WhatsApp, Facebook, X, iMessage). Generated once at build time.
// Replace with a photo later by adding src/app/opengraph-image.jpg (under ~300 KB) and deleting this file.
export const alt = `${SITE_NAME}, ${SITE_ADDRESS.streetAddress}, ${SITE_ADDRESS.addressLocality}`
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

const green = '#126650'
const ink = '#173c42'
const muted = '#3d5a5f'

// The hero's masjid outline (src/components/AeroLandscape.tsx), drawn in the light theme's colours.
const masjidSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="320 55 200 180" fill="none">
  <g fill="#f9fcfa" stroke="${green}" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round">
    <path d="M370 222V160H492V222Z"/>
    <path d="M382 160C382 132 413 126 431 100C450 126 481 132 481 160Z"/>
    <path d="M431 100V87M431 88C421 88 421 76 427 73C424 82 432 86 438 80C437 85 434 88 431 88Z"/>
    <path d="M345 222V120H341L349 108V76L354 67L359 76V108L367 120H363V222Z"/>
    <path d="M341 120H367M340 144H368M346 151H362" fill="none"/>
    <path d="M409 222V195C409 183 422 180 431 169C440 180 453 183 453 195V222Z" fill="#3d9972"/>
    <path d="M383 201V185Q389 173 395 185V201ZM465 201V185Q471 173 477 185V201Z" fill="#fff5c5"/>
    <path d="M329 222H508" fill="none"/>
  </g>
</svg>`

const hillsSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 280" preserveAspectRatio="none">
  <path d="M0 196C110 108 221 235 358 161C475 98 557 131 640 108V280H0Z" fill="#80c89c" opacity=".65"/>
  <path d="M0 232C159 146 285 271 452 193C520 161 583 179 640 160V280H0Z" fill="#3d9972" opacity=".65"/>
</svg>`

const dataUri = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`

export default async function OpengraphImage() {
  const fonts = join(process.cwd(), 'src/assets/fonts')
  const [regular, bold] = await Promise.all([
    readFile(join(fonts, 'Poppins-Regular.ttf')),
    readFile(join(fonts, 'Poppins-Bold.ttf')),
  ])

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          position: 'relative',
          background: 'linear-gradient(155deg, #f9fdfb 0%, #cceefa 70%, #b2e2f5 100%)',
          fontFamily: 'Poppins',
          color: ink,
        }}
      >
        <img src={dataUri(hillsSvg)} width={1200} height={250} style={{ position: 'absolute', left: 0, bottom: 0 }} alt="" />
        <div style={{ position: 'absolute', right: 170, top: 120, width: 190, height: 190, borderRadius: 999, background: '#fff5c5', opacity: 0.7 }} />
        <img src={dataUri(masjidSvg)} width={420} height={378} style={{ position: 'absolute', right: 70, bottom: 70 }} alt="" />

        <div style={{ display: 'flex', flexDirection: 'column', padding: '78px 80px', width: 720 }}>
          <div style={{ display: 'flex', fontSize: 26, color: muted, letterSpacing: 4, textTransform: 'uppercase' }}>
            Birmingham
          </div>
          <div style={{ display: 'flex', marginTop: 18, fontSize: 92, fontWeight: 700, lineHeight: 1.05, letterSpacing: -3, color: green }}>
            {SITE_NAME}
          </div>
          <div style={{ display: 'flex', marginTop: 26, fontSize: 30, color: ink, whiteSpace: 'nowrap' }}>
            {`${SITE_ADDRESS.streetAddress}, ${SITE_ADDRESS.addressLocality} ${SITE_ADDRESS.postalCode}`}
          </div>
          <div style={{ display: 'flex', marginTop: 40, fontSize: 24, fontWeight: 700, color: '#ffffff', whiteSpace: 'nowrap' }}>
            <div style={{ display: 'flex', padding: '14px 24px', borderRadius: 18, background: green }}>
              Prayer &amp; Jumu&apos;ah times · Donate · Contact
            </div>
          </div>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: 'Poppins', data: regular, weight: 400, style: 'normal' },
        { name: 'Poppins', data: bold, weight: 700, style: 'normal' },
      ],
    }
  )
}
