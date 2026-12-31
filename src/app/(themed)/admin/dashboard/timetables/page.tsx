'use client'

import ManageTimetables from '../DashBoardComponents/ManageTimetables'
import { useToast } from '../useToast'

export default function TimetablesPage() {
  const { onSuccess, onError, toast } = useToast()
  return (
    <main id="admin-main" tabIndex={-1} className="admin-main admin-narrow">
      <div className="editor-heading"><h1>Timetables</h1></div>
      <ManageTimetables onSuccess={onSuccess} onError={onError} />
      {toast}
    </main>
  )
}
