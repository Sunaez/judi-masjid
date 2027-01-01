import { doc, onSnapshot, serverTimestamp, setDoc, type FirestoreError, type Unsubscribe } from 'firebase/firestore'
import { auth, db } from '../firebase'
import { ensureAdminAccess } from '../adminClient'
import { normalizeEidPrayer, validateEidPrayer, type EidPrayer } from '../eidPrayer'
import { refreshPublicPages } from '../refreshPublicPages'
import { isOfflineGuess, offlineError } from './offlineGuess'

const EID_PRAYER_REF = doc(db, 'settings', 'eidPrayer')

export function subscribeEidPrayer(onChange: (prayer: EidPrayer) => void, onError?: (error: FirestoreError) => void): Unsubscribe {
  return onSnapshot(EID_PRAYER_REF, snapshot => {
    if (isOfflineGuess(snapshot, !snapshot.exists())) return onError?.(offlineError())
    onChange(normalizeEidPrayer(snapshot.data()))
  }, onError)
}

export async function saveEidPrayer(prayer: EidPrayer): Promise<void> {
  const validationError = validateEidPrayer(prayer)
  if (validationError) throw new Error(validationError)

  await auth.authStateReady()
  await ensureAdminAccess(auth.currentUser)
  const { enabled, name, date, time, place } = prayer
  await setDoc(EID_PRAYER_REF, { enabled, name, date, time, place: place.trim(), updatedAt: serverTimestamp() })
  void refreshPublicPages()
}
