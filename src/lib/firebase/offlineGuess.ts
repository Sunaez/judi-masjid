import type { FirestoreError } from 'firebase/firestore'

/**
 * Offline with nothing cached, Firestore listeners and getDocs report a document as missing or a list
 * as empty. That says nothing about what is saved, so it must not replace what is already known.
 */
export function isOfflineGuess(snapshot: { metadata?: { fromCache: boolean } }, isEmpty: boolean): boolean {
  return isEmpty && Boolean(snapshot.metadata?.fromCache)
}

/** What to report instead; recoveringSubscription then keeps trying until the server answers. */
export const offlineError = () => Object.assign(new Error('Firestore is offline'), { code: 'unavailable' }) as FirestoreError
