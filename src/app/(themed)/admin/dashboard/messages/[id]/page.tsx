'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams, useSearchParams } from 'next/navigation'
import { getMessage } from '@/lib/firebase/messages'
import { draftFrom, newDraft, type MessageDraft } from '@/lib/messageDraft'
import NavBar from '../../../AdminComponents/NavBar'
import MessageForm, { MESSAGES_PATH } from '../MessageForm'

/** /messages/new, /messages/new?from=ID for a copy, or /messages/ID. */
export default function MessagePage() {
  const id = useParams<{ id: string }>().id
  const copyOf = useSearchParams().get('from')
  const isNew = id === 'new'
  const source = isNew ? copyOf : id
  const draftKey = isNew ? (copyOf ? `copy-${copyOf}` : 'new') : id
  const [loaded, setLoaded] = useState<{ key: string; draft: MessageDraft } | null>(null)
  const [problem, setProblem] = useState<'missing' | 'failed' | null>(null)

  const load = useCallback(async () => {
    setProblem(null)
    if (!source) return setLoaded({ key: draftKey, draft: newDraft() })
    try {
      const message = await getMessage(source)
      if (message) setLoaded({ key: draftKey, draft: { ...draftFrom(message), ...(isNew && { enabled: true }) } })
      else setProblem('missing')
    } catch (error) {
      console.error('Could not load the message:', error)
      setProblem('failed')
    }
  }, [source, draftKey, isNew])
  useEffect(() => { void load() }, [load])

  return (
    <>
      <NavBar />
      {loaded?.key === draftKey ? <MessageForm key={draftKey} id={isNew ? null : id} draftKey={draftKey} initial={loaded.draft} /> : (
        <main id="admin-main" tabIndex={-1} className="admin-main message-editor">
          {problem === null && <div className="admin-loading" role="status">Loading the message…</div>}
          {problem === 'missing' && <div className="admin-empty" role="alert"><strong>This message no longer exists</strong><Link href={MESSAGES_PATH} className="aero-button aero-button-secondary">All messages</Link></div>}
          {problem === 'failed' && <div className="admin-empty" role="alert"><strong>The message could not be loaded</strong><button type="button" className="aero-button aero-button-secondary" onClick={() => void load()}>Try again</button></div>}
        </main>
      )}
    </>
  )
}
