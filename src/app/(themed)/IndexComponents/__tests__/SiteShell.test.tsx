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

  describe('when Stripe returns to /donate', () => {
    const fetchMock = jest.fn()
    const comeBack = (sessionId: string, answer?: { status?: number; state?: string }) => {
      pathname = '/donate'
      window.history.replaceState(null, '', `/donate?donation=success&session_id=${sessionId}`)
      const { status = 200, state } = answer ?? {}
      fetchMock.mockResolvedValue({ ok: status < 400, status, json: async () => ({ state }) })
      render(<SiteShell><p>page</p></SiteShell>)
    }

    beforeEach(() => {
      fetchMock.mockReset()
      global.fetch = fetchMock as unknown as typeof fetch
      jest.spyOn(console, 'error').mockImplementation(() => {})
    })
    afterEach(() => jest.restoreAllMocks())

    it('says thank you once Stripe confirms the payment', async () => {
      comeBack('cs_test_abc', { state: 'paid' })
      expect(await screen.findByRole('dialog', { name: /jazakallah khair/i })).toBeInTheDocument()
      expect(fetchMock.mock.calls[0][0]).toBe('/api/stripe/checkout-session?session_id=cs_test_abc')
    })

    it('does not say a slow bank payment has arrived', async () => {
      comeBack('cs_test_abc', { state: 'processing' })
      expect(await screen.findByRole('dialog', { name: /being processed/i })).toBeInTheDocument()
    })

    it('says so when the payment cannot be checked', async () => {
      comeBack('cs_test_abc', { status: 503 })
      expect(await screen.findByRole('dialog', { name: /could not check/i })).toBeInTheDocument()
      expect(screen.queryByText(/jazakallah/i)).not.toBeInTheDocument()
    })

    it.each([
      ['an unpaid donation', 'cs_test_abc', { state: 'unpaid' }],
      ['one Stripe does not know', 'cs_test_gone', { status: 404 }],
      ['a made-up address', 'fake', undefined],
    ])('shows nothing for %s, and tidies the address', async (_what, sessionId, answer) => {
      comeBack(sessionId, answer)
      await waitFor(() => expect(window.location.search).toBe(''))
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      if (!answer) expect(fetchMock).not.toHaveBeenCalled()
    })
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
