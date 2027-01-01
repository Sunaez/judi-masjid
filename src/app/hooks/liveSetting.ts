// A setting the admin edits, live on every screen that is open. One Firestore listener is shared by
// every component that asks, and the last value is kept in localStorage so a screen that restarts
// offline still has it.
import type { FirestoreError } from 'firebase/firestore'
import { useSyncExternalStore } from 'react'
import { recoveringSubscription } from '@/lib/recoveringSubscription'

type Subscribe<T> = (onChange: (value: T) => void, onError?: (error: FirestoreError) => void) => () => void

export function createLiveSetting<T>({ storageKey, fallback, normalize, load }: {
  storageKey: string
  /** Used until something is known. */
  fallback: T
  normalize: (data: unknown) => T
  /** Loaded on demand so components that only need the fallback don't pull in Firebase. */
  load: () => Promise<Subscribe<T>>
}): () => T {
  let current: T | null = null
  let listening = false
  const listeners = new Set<() => void>()
  const warn = (error: unknown) => console.warn(`[${storageKey}] couldn't load the setting:`, error)

  function readStored(): T {
    try {
      const raw = window.localStorage.getItem(storageKey)
      return raw ? normalize(JSON.parse(raw)) : fallback
    } catch {
      return fallback
    }
  }

  function getSnapshot(): T {
    current ??= readStored()
    return current
  }

  function startListening() {
    if (listening) return
    listening = true
    load()
      .then(subscribe => {
        // Never stopped: one listener serves the page for as long as it is open.
        recoveringSubscription<T>(subscribe, value => {
          const saved = JSON.stringify(value)
          // The same value again must not make the screens start over.
          if (saved !== JSON.stringify(getSnapshot())) {
            current = value
            listeners.forEach(listener => listener())
          }
          try { window.localStorage.setItem(storageKey, saved) } catch { /* storage full or blocked */ }
        }, warn)
      })
      .catch(error => {
        listening = false
        warn(error)
      })
  }

  const subscribe = (listener: () => void) => {
    listeners.add(listener)
    startListening()
    return () => { listeners.delete(listener) }
  }
  const getFallback = () => fallback
  return () => useSyncExternalStore(subscribe, getSnapshot, getFallback)
}
