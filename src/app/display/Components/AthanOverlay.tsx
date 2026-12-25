'use client'

import { memo, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'

import { useJumuahTimes } from '@/app/hooks/useJumuahTimes'
import { getAthanPhase, type AthanPhase } from '@/lib/prayerTimeUtils'
import { useDebugContext } from '../context/DebugContext'
import { usePrayerTimesContext } from '../context/PrayerTimesContext'
import TimeUntil from './TimeUntil'

const PREVIEW_COUNTDOWN_MS = 10_000
const PREVIEW_MESSAGE_MS = 10_000

/** Key 8: ten seconds of countdown, then the athan message. */
function previewPhase(at: Date, now: Date): AthanPhase | null {
  const sinceAthan = now.getTime() - at.getTime()
  if (sinceAthan >= PREVIEW_MESSAGE_MS) return null
  return { phase: sinceAthan < 0 ? 'countdown' : 'athan', name: 'Test', at, jamaat: { label: "Jama'at", time: '--:--' } }
}

/**
 * Covers only the "Time until…" strip along the bottom: a one-minute countdown to the athan, then
 * a message for two minutes. Everything is worked out from the clock, so a reload carries on.
 */
const AthanOverlay = memo(function AthanOverlay() {
  const { prayerTimes } = usePrayerTimesContext()
  const { athanTestSignal } = useDebugContext()
  const jumuahTimes = useJumuahTimes()
  const reducedMotion = useReducedMotion()
  const [now, setNow] = useState(() => new Date())
  const [previewAt, setPreviewAt] = useState<Date | null>(null)
  const lastTestSignal = useRef(athanTestSignal)

  // Tick on the second, so the message appears exactly when the countdown reaches zero.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const tick = () => {
      const current = new Date()
      setNow(current)
      timer = setTimeout(tick, 1000 - current.getMilliseconds())
    }
    tick()
    return () => clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (athanTestSignal === lastTestSignal.current) return
    lastTestSignal.current = athanTestSignal
    const current = new Date()
    setNow(current)
    setPreviewAt(new Date(current.getTime() + PREVIEW_COUNTDOWN_MS))
  }, [athanTestSignal])

  const athan = (previewAt && previewPhase(previewAt, now)) ?? getAthanPhase(prayerTimes, now, jumuahTimes)

  return (
    <AnimatePresence>
      {athan && (
        <motion.div
          key={`${athan.name}-${athan.at.getTime()}`}
          className="athan-overlay"
          data-display-busy="athan"
          data-phase={athan.phase}
          initial={{ opacity: 0, y: reducedMotion ? 0 : '100%' }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: reducedMotion ? 0 : '100%' }}
          transition={{ duration: reducedMotion ? 0 : 0.5 }}
        >
          <div className="athan-overlay-content">
            {athan.phase === 'countdown' ? (
              <TimeUntil eventName={`${athan.name} athan`} eventTime={athan.at} />
            ) : (
              <p role="status" className="athan-overlay-message">
                <strong>It is now time for {athan.name} athan</strong>
                {athan.jamaat && <span>{athan.jamaat.label} at {athan.jamaat.time}</span>}
              </p>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
})

export default AthanOverlay
