'use client'

import { useEffect, useState } from 'react'

const DISPLAY_RETRY_MS = 30_000

// Self-contained: this replaces the root layout, so it can't rely on the site's styles.
const CSS = `
  :root { color-scheme: light dark; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #f4faf7; color: #173c42; font-family: system-ui, sans-serif; text-align: center; }
  main { padding: 32px 24px; max-width: 32rem; }
  h1 { margin: 0; font-size: 2rem; }
  p { margin: 16px 0 28px; line-height: 1.7; }
  button, a { display: inline-block; box-sizing: border-box; margin: 6px; padding: 14px 22px; border: 1px solid #126650; border-radius: 14px; background: #126650; color: #fff; font: 700 1rem/1.2 system-ui, sans-serif; text-decoration: none; cursor: pointer; }
  a { background: transparent; color: #126650; }
  @media (prefers-color-scheme: dark) {
    body { background: #1a1512; color: #f7ead5; }
    button { border-color: #efbd77; background: #efbd77; color: #302116; }
    a { border-color: #efbd77; color: #efbd77; }
  }
`

/** The last resort, when even the root layout or the display's own recovery has failed. */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  const [onDisplay, setOnDisplay] = useState(false)
  useEffect(() => { console.error('[GlobalError]', error) }, [error])

  // Nobody is there to press a button on the masjid display, so it restarts itself. It checks the
  // site answers first: reloading while offline could leave the browser's own error page up for good.
  useEffect(() => {
    if (!/^\/display(\/|$)/.test(window.location.pathname)) return
    setOnDisplay(true)
    const timer = setInterval(() => {
      fetch(`/api/deployment-version?t=${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout(15_000) })
        .then(response => { if (response.ok) window.location.reload() })
        .catch(() => { /* Still offline; try again next time. */ })
    }, DISPLAY_RETRY_MS)
    return () => clearInterval(timer)
  }, [])

  return (
    <html lang="en-GB">
      <body>
        <title>Something went wrong · Al-Judi Masjid</title>
        <style dangerouslySetInnerHTML={{ __html: CSS }} />
        <main>
          <h1>Something went wrong</h1>
          <p>{onDisplay ? 'The display will restart by itself shortly.' : "Sorry, this page couldn't be shown. Please try again."}</p>
          <button type="button" onClick={() => window.location.reload()}>Try again</button>
          {/* A full page load, because the app itself has failed. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          {!onDisplay && <a href="/">Go to the home page</a>}
        </main>
      </body>
    </html>
  )
}
