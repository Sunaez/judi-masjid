'use client'

import '@/app/display/display.css'
import { useLayoutEffect, useRef, useState } from 'react'
import { Play } from 'lucide-react'
import IslamicBackdrop from '@/app/display/Components/IslamicBackdrop'
import MessageView from '@/app/display/Components/Rotator/MessageView'
import type { MessageData } from '@/app/display/Components/Rotator/types'
import { messageText } from '@/lib/messageRules'

const STAGE_WIDTH = 1920

/** The message part of the TV, drawn by the display's own components at its real size, then scaled down. */
export default function TvPreview({ message, autoPlay = false }: { message: MessageData; autoPlay?: boolean }) {
  const frame = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0)
  const [plays, setPlays] = useState(autoPlay ? 0 : -1)
  const [fits, setFits] = useState(true)
  const { arabic, english } = messageText(message)

  useLayoutEffect(() => {
    const element = frame.current
    if (!element) return
    const measure = () => setScale(element.clientWidth / STAGE_WIDTH)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  return (
    <div className="tv-preview">
      <div ref={frame} className="tv-preview-frame" role="group" aria-label="Preview of the TV">
        <div className="tv-preview-stage" style={{ transform: `scale(${scale})` }}>
          <IslamicBackdrop />
          <div className="tv-preview-message">
            {arabic || english
              ? <MessageView message={message} playKey={plays} onFit={setFits} />
              : <p className="tv-preview-empty">Your message will appear here</p>}
          </div>
        </div>
      </div>
      <div className="tv-preview-bar">
        <p>{fits ? 'Prayer times stay below it on the TV.' : <strong>Too long for the TV: the end is cut off. Shorten it.</strong>}</p>
        <button type="button" onClick={() => setPlays(count => count + 1)} disabled={!arabic && !english}><Play size={15} aria-hidden="true" /> Play animation</button>
      </div>
    </div>
  )
}
