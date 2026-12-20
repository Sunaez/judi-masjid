import type { ReactNode } from 'react'

/** Heading and container for the inner pages (prayer times, donate, contact, resources). */
export default function SectionShell({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string
  title: string
  children: ReactNode
}) {
  return (
    <section className="px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-7xl">
        <div className="mb-6">
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[var(--text-muted)]">
            {eyebrow}
          </p>
          <h1 className="mt-2 text-3xl font-bold leading-tight text-[var(--accent-color)] md:text-5xl">
            {title}
          </h1>
        </div>
        {children}
      </div>
    </section>
  )
}
