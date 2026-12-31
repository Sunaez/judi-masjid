export default function Switch({ on, onChange, label, showLabel = false }: { on: boolean; onChange: (on: boolean) => void; label: string; showLabel?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={showLabel ? undefined : label} className="admin-switch" onClick={() => onChange(!on)}>
      <span className="admin-switch-track" aria-hidden="true" />{showLabel && <span>{label}</span>}
    </button>
  )
}
