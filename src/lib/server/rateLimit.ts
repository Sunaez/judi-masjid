// A simple limit on how often one visitor can call an endpoint. The counts are kept in memory, so
// each server instance has its own: enough to stop one machine hammering the site, not a
// distributed attack (Vercel's firewall is the place for that).

interface Window { count: number; endsAt: number }

const MAX_TRACKED = 5_000

export interface RateLimit {
  /** Counts one request. Returns null if it is allowed, or how many seconds to wait. */
  check: (key: string, now?: number) => number | null
}

export function createRateLimit({ limit, windowMs }: { limit: number; windowMs: number }): RateLimit {
  const windows = new Map<string, Window>()

  return {
    check(key, now = Date.now()) {
      const current = windows.get(key)
      if (current && current.endsAt > now) {
        current.count += 1
        return current.count > limit ? Math.ceil((current.endsAt - now) / 1000) : null
      }
      // Forget finished windows, and the oldest if there are still too many, so this can't grow for ever.
      if (windows.size >= MAX_TRACKED) {
        for (const [other, { endsAt }] of windows) if (endsAt <= now) windows.delete(other)
        for (const other of windows.keys()) {
          if (windows.size < MAX_TRACKED) break
          windows.delete(other)
        }
      }
      windows.delete(key)
      windows.set(key, { count: 1, endsAt: now + windowMs })
      return null
    },
  }
}

/** The visitor's address as the host reports it. On Vercel these headers can't be forged. */
export function visitorAddress(headers: Headers): string {
  return headers.get('x-real-ip')?.trim() || headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown'
}
