import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

export interface SettingsCardProps {
  onSuccess: (message: string) => void
  onError: (message: string) => void
}

/** The frame of a settings card: heading, a spinner until the saved settings are known, then the form. */
export default function SettingsCard({ Icon, title, description, loading, children }: {
  Icon: LucideIcon
  title: string
  description: string
  loading: boolean
  children: ReactNode
}) {
  return (
    <section className="aero-panel admin-settings-card">
      <div className="admin-settings-heading">
        <div className="admin-settings-title">
          <span className="rounded-lg p-3"><Icon size={22} aria-hidden="true" /></span>
          <div>
            <h2 className="font-semibold text-[var(--accent-color)]">{title}</h2>
            <p className="text-sm text-[var(--text-muted)]">{description}</p>
          </div>
        </div>
      </div>
      {loading ? (
        <div className="flex items-center justify-center py-8" role="status"><span className="sr-only">Loading settings...</span>
          <div className="h-7 w-7 animate-spin rounded-full border-4 border-[var(--secondary-color)] border-t-[var(--accent-color)]" />
        </div>
      ) : children}
    </section>
  )
}
