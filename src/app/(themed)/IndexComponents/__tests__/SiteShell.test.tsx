import { render, screen, waitFor } from '@testing-library/react'

const replace = jest.fn()
let pathname = '/'

jest.mock('next/navigation', () => ({
  usePathname: () => pathname,
  useRouter: () => ({ replace }),
}))
jest.mock('../../../display/context/PrayerTimesContext', () => ({
  usePrayerTimesContext: () => ({ isEid: false }),
}))
jest.mock('@/app/hooks/useWeather', () => ({ useWeather: () => ({ weather: null }) }))
jest.mock('../EidSalahNotice', () => ({ __esModule: true, default: () => null }))
jest.mock('next-themes', () => ({ useTheme: () => ({ theme: 'system', setTheme: jest.fn() }) }))

import SiteShell, { LEGACY_HASH_ROUTES } from '../SiteShell'

describe('SiteShell', () => {
  beforeEach(() => {
    replace.mockReset()
    pathname = '/'
  })

  it.each(Object.entries(LEGACY_HASH_ROUTES).filter(([, to]) => to !== '/'))(
    'sends the old %s link to %s',
    async (hash, to) => {
      window.history.replaceState(null, '', `/${hash}`)
      render(<SiteShell><p>page</p></SiteShell>)
      await waitFor(() => expect(replace).toHaveBeenCalledWith(to))
    }
  )

  it('keeps the query string, so an old Stripe cancel link still shows its message', async () => {
    window.history.replaceState(null, '', '/?donation=cancelled#donate')
    render(<SiteShell><p>page</p></SiteShell>)
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/donate?donation=cancelled'))
  })

  it('leaves the home page alone without a known hash', () => {
    window.history.replaceState(null, '', '/#home-prayers')
    render(<SiteShell><p>page</p></SiteShell>)
    expect(replace).not.toHaveBeenCalled()
  })

  it('marks the current page in the navigation', () => {
    pathname = '/donate'
    window.history.replaceState(null, '', '/donate')
    render(<SiteShell><p>page</p></SiteShell>)
    expect(screen.getByRole('link', { name: 'Donate' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current')
  })

  it('shows the thank-you message when Stripe returns to /donate', async () => {
    pathname = '/donate'
    window.history.replaceState(null, '', '/donate?donation=success&session_id=cs_test')
    render(<SiteShell><p>page</p></SiteShell>)
    expect(await screen.findByRole('dialog', { name: /jazakallah khair/i })).toBeInTheDocument()
  })
})

describe('SiteShell hash changes', () => {
  it('redirects when an old #section link is followed from the home page itself', async () => {
    pathname = '/'
    window.history.replaceState(null, '', '/')
    render(<SiteShell><p>page</p></SiteShell>)
    replace.mockReset()
    window.history.replaceState(null, '', '/#contact')
    window.dispatchEvent(new HashChangeEvent('hashchange'))
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/contact'))
  })
})
