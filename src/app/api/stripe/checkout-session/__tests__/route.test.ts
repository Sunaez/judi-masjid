/** @jest-environment node */
import { NextRequest } from 'next/server'

const create = jest.fn()
const retrieve = jest.fn()
class StripeError extends Error {
  constructor(message: string, readonly code?: string) { super(message) }
}

jest.mock('stripe', () => {
  const Stripe = jest.fn(() => ({ checkout: { sessions: { create, retrieve } } }))
  return { __esModule: true, default: Object.assign(Stripe, { errors: { StripeError } }) }
})

const ENDPOINT = 'http://localhost:3000/api/stripe/checkout-session'
const donate = (body: unknown, headers: Record<string, string> = {}) =>
  new NextRequest(ENDPOINT, { method: 'POST', body: JSON.stringify(body), headers: { host: 'localhost:3000', 'x-real-ip': '203.0.113.1', ...headers } })
const check = (sessionId: string) => new NextRequest(`${ENDPOINT}?session_id=${sessionId}`)

async function load(key: string | undefined = 'sk_test_x') {
  jest.resetModules()
  if (key) process.env.STRIPE_SECRET_KEY = key
  else delete process.env.STRIPE_SECRET_KEY
  return import('../route')
}

describe('/api/stripe/checkout-session', () => {
  const originalEnv = { ...process.env }

  beforeEach(() => {
    create.mockReset().mockResolvedValue({ id: 'cs_test_1', url: 'https://checkout.stripe.com/c/1' })
    retrieve.mockReset()
    delete process.env.NEXT_PUBLIC_SITE_URL
    jest.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => {
    process.env = { ...originalEnv }
    jest.restoreAllMocks()
  })

  it('starts a donation and has Stripe send the donor back to this site', async () => {
    const { POST } = await load()
    const response = await POST(donate({ amount: 20, frequency: 'once' }, { origin: 'http://localhost:3000' }))
    expect(await response.json()).toMatchObject({ url: 'https://checkout.stripe.com/c/1' })
    expect(create.mock.calls[0][0].line_items[0].price_data.unit_amount).toBe(2000)
    expect(create.mock.calls[0][0].success_url).toMatch(/^http:\/\/localhost:3000\/donate\?donation=success/)
  })

  it("does not send the donor to another site named in the request", async () => {
    const { POST } = await load()
    await POST(donate({ amount: 20 }, { origin: 'https://evil.example' }))
    expect(create.mock.calls[0][0].success_url).toMatch(/^http:\/\/localhost:3000\//)
  })

  it.each([0, 100_001, 'abc'])('refuses an amount of %s', async amount => {
    const { POST } = await load()
    const response = await POST(donate({ amount }))
    expect(response.status).toBe(400)
    expect((await response.json()).error).toMatch(/£1 to £100,000/)
  })

  it('tells donors nothing about the setup when Stripe is not configured', async () => {
    const { POST } = await load('')
    const response = await POST(donate({ amount: 20 }))
    expect(response.status).toBe(503)
    expect((await response.json()).error).toMatch(/not available right now/)
  })

  it("keeps Stripe's own error messages out of the answer", async () => {
    const { POST } = await load()
    create.mockRejectedValue(new StripeError('Invalid API Key provided: sk_test_x'))
    const response = await POST(donate({ amount: 20 }))
    expect(response.status).toBe(502)
    expect(await response.text()).not.toContain('sk_test')
  })

  it('stops one visitor who asks too often, but not the others', async () => {
    const { POST } = await load()
    const statuses: number[] = []
    for (let i = 0; i < 41; i++) statuses.push((await POST(donate({ amount: 20 }))).status)
    expect(statuses.filter(status => status === 200)).toHaveLength(40)
    const refused = await POST(donate({ amount: 20 }))
    expect(refused.status).toBe(429)
    expect(Number(refused.headers.get('retry-after'))).toBeGreaterThan(0)
    expect((await POST(donate({ amount: 20 }, { 'x-real-ip': '203.0.113.2' }))).status).toBe(200)
  })

  it.each([
    [{ status: 'complete', payment_status: 'paid' }, 'paid'],
    [{ status: 'complete', payment_status: 'unpaid' }, 'processing'],
    [{ status: 'open', payment_status: 'unpaid' }, 'unpaid'],
    [{ status: 'expired', payment_status: 'unpaid' }, 'unpaid'],
  ])('reports %j as %s, and nothing else about it', async (session, state) => {
    const { GET } = await load()
    retrieve.mockResolvedValue({ ...session, customer_details: { email: 'donor@example.com' } })
    expect(await (await GET(check('cs_test_abc'))).json()).toEqual({ state })
  })

  it('answers 404 for a session that is made up or unknown to Stripe', async () => {
    const { GET } = await load()
    expect((await GET(check('fake'))).status).toBe(404)
    expect(retrieve).not.toHaveBeenCalled()
    retrieve.mockRejectedValue(new StripeError('No such checkout.session', 'resource_missing'))
    expect((await GET(check('cs_test_gone'))).status).toBe(404)
  })

  it('answers 503 when Stripe cannot be reached', async () => {
    const { GET } = await load()
    retrieve.mockRejectedValue(new StripeError('Connection error'))
    expect((await GET(check('cs_test_abc'))).status).toBe(503)
  })
})
