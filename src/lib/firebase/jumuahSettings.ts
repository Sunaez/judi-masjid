import { doc, onSnapshot, serverTimestamp, setDoc, type FirestoreError, type Unsubscribe } from 'firebase/firestore'
import { auth, db } from '../firebase'
import { ensureAdminAccess } from '../adminClient'
import { DEFAULT_JUMUAH_TIMES, normalizeJumuahTimes, validateJumuahTimes, type JumuahTimes } from '../jumuah'
import { refreshPublicPages } from '../refreshPublicPages'
import { isOfflineGuess, offlineError } from './offlineGuess'

const JUMUAH_SETTINGS_REF = doc(db, 'settings', 'jumuah')

export function subscribeJumuahTimes(
  onChange: (times: JumuahTimes) => void,
  onError?: (error: FirestoreError) => void,
): Unsubscribe {
  return onSnapshot(
    JUMUAH_SETTINGS_REF,
    snapshot => {
      if (isOfflineGuess(snapshot, !snapshot.exists())) return onError?.(offlineError())
      onChange(snapshot.exists() ? normalizeJumuahTimes(snapshot.data()) : DEFAULT_JUMUAH_TIMES)
    },
    onError,
  )
}

export async function saveJumuahTimes(times: JumuahTimes): Promise<void> {
  const validationError = validateJumuahTimes(times)
  if (validationError) throw new Error(validationError)

  await auth.authStateReady()
  await ensureAdminAccess(auth.currentUser)
  await setDoc(JUMUAH_SETTINGS_REF, { winter: times.winter, summer: times.summer, updatedAt: serverTimestamp() }, { merge: true })
  void refreshPublicPages()
}
