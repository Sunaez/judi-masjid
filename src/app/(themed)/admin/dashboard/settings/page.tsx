'use client'

import ControlSlideshow from '../DashBoardComponents/ControlSlideshow'
import DonationSettings from '../DashBoardComponents/DonationSettings'
import JumuahSettings from '../DashBoardComponents/JumuahSettings'
import { useToast } from '../useToast'

export default function SettingsPage() {
  const { onSuccess, onError, toast } = useToast()
  return (
    <main id="admin-main" tabIndex={-1} className="admin-main">
      <div className="editor-heading"><h1>Settings</h1></div>
      <div className="admin-settings-grid">
        <JumuahSettings onSuccess={onSuccess} onError={onError} />
        <ControlSlideshow onSuccess={onSuccess} onError={onError} />
        <DonationSettings onSuccess={onSuccess} onError={onError} />
      </div>
      {toast}
    </main>
  )
}
