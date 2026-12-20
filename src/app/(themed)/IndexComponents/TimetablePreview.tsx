'use client'

import { useState } from 'react'
import dynamic from 'next/dynamic'
import { Expand } from 'lucide-react'

const TimetablePreviewDialog = dynamic(() => import('./TimetablePreviewDialog'), { ssr: false })

/** "View timetable" button and preview dialog. Downloading is the card's own button. */
export default function TimetablePreview({ imageSrc, label }: { imageSrc: string; label: string }) {
  const [open, setOpen] = useState(false)
  // Mounted from the first click on, so closing keeps the dialog's exit transition.
  const [requested, setRequested] = useState(false)

  return (
    <>
      <button
        type="button"
        onClick={() => { setRequested(true); setOpen(true) }}
        className="aero-button aero-button-secondary prayer-table-preview"
        aria-haspopup="dialog"
      >
        <Expand size={17} aria-hidden="true" /> View timetable
      </button>
      {requested && (
        <TimetablePreviewDialog open={open} onClose={() => setOpen(false)} imageSrc={imageSrc} label={label} />
      )}
    </>
  )
}
