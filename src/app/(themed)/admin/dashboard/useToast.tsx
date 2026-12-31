'use client'

import { useCallback, useState } from 'react'
import Notification from './DashBoardComponents/Notification'

/** One notice at a time. The callbacks are stable, so they don't restart a page's subscriptions. */
export function useToast() {
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const onSuccess = useCallback((message: string) => setToast({ type: 'success', message }), [])
  const onError = useCallback((message: string) => setToast({ type: 'error', message }), [])
  const dismiss = useCallback(() => setToast(null), [])
  return { onSuccess, onError, toast: toast && <Notification type={toast.type} message={toast.message} onDone={dismiss} /> }
}
