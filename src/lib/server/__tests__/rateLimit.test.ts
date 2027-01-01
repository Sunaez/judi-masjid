/** @jest-environment node */
import { createRateLimit, visitorAddress } from '../rateLimit'

describe('createRateLimit', () => {
  it('allows the limit in a window, then says how long to wait, then starts again', () => {
    const { check } = createRateLimit({ limit: 2, windowMs: 60_000 })
    expect([check('a', 0), check('a', 1_000)]).toEqual([null, null])
    expect(check('a', 30_000)).toBe(30)
    expect(check('b', 30_000)).toBeNull()
    expect(check('a', 60_000)).toBeNull()
  })

  it('still counts a visitor after thousands of others', () => {
    const { check } = createRateLimit({ limit: 1, windowMs: 60_000 })
    for (let i = 0; i < 12_000; i++) check(`visitor-${i}`, 0)
    expect(check('visitor-11999', 1)).not.toBeNull()
  })
})

it('takes the visitor address from the host, not a guess', () => {
  expect(visitorAddress(new Headers({ 'x-real-ip': '203.0.113.1' }))).toBe('203.0.113.1')
  expect(visitorAddress(new Headers({ 'x-forwarded-for': '203.0.113.2, 10.0.0.1' }))).toBe('203.0.113.2')
  expect(visitorAddress(new Headers())).toBe('unknown')
})
