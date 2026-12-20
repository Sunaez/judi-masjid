'use client'

import { useState } from 'react'
import { Dialog, DialogPanel, DialogTitle } from '@headlessui/react'
import { ExternalLink, X } from 'lucide-react'

/** Loaded on the first "View timetable" click, so the dialog code stays out of the page bundle. */
export default function TimetablePreviewDialog({ open, onClose, imageSrc, label }: {
  open: boolean
  onClose: () => void
  imageSrc: string
  label: string
}) {
  const [failedImage, setFailedImage] = useState<string | null>(null)
  const previewFailed = failedImage === imageSrc

  return (
    <Dialog open={open} onClose={onClose} className="public-theme relative z-50">
      <div className="fixed inset-0 bg-[var(--overlay-darkest)]" aria-hidden="true" />
      <div className="fixed inset-0 flex items-center justify-center p-4">
        <DialogPanel className="aero-panel flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-color)] p-4">
            <DialogTitle className="font-bold">{label}</DialogTitle>
            <div className="flex items-center gap-2">
              <a href={imageSrc} target="_blank" rel="noopener" className="aero-button aero-button-secondary">
                <ExternalLink size={17} aria-hidden="true" /> Open full size
              </a>
              <button
                type="button"
                onClick={onClose}
                className="grid h-11 w-11 place-items-center rounded-full bg-[var(--surface-soft)]"
                aria-label="Close timetable preview"
              >
                <X size={22} aria-hidden="true" />
              </button>
            </div>
          </div>
          <div className="overflow-auto p-2">
            {previewFailed ? (
              <div className="p-6 text-center">
                <p role="alert" className="mb-4">The timetable could not be loaded. Please try again.</p>
                <button type="button" onClick={() => setFailedImage(null)} className="aero-button aero-button-secondary">Try again</button>
              </div>
            ) : (
              // Served by /timetable or the bundled monthly file; next/image adds nothing here.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={imageSrc} alt={label} onError={() => setFailedImage(imageSrc)} className="h-auto w-full" />
            )}
          </div>
        </DialogPanel>
      </div>
    </Dialog>
  )
}
