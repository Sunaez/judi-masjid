import type { ReactNode } from 'react'

/** A short "something isn't right" message with what to do next. Styled in public-theme.css. */
export default function StatusPage({ title, message, embedded = false, children }: {
  title: string
  message: string
  /** Shown under a page header that is still in place, so it doesn't fill the screen or repeat the landmark. */
  embedded?: boolean
  /** Buttons and links. */
  children: ReactNode
}) {
  const Root = embedded ? 'div' : 'main'
  return (
    <Root className={`public-theme status-page${embedded ? ' status-page-embedded' : ''}`}>
      <div className="aero-panel status-page-panel">
        <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 26V16h20v10M9 16c0-5 5-6 8-11 3 5 8 6 8 11M17 5V2M14 26v-6q3-5 6 0v6M3 26V9M1 10h4M3 9V5M1 26h28" /></svg>
        <h1>{title}</h1>
        <p>{message}</p>
        <div className="status-page-actions">{children}</div>
      </div>
    </Root>
  )
}
