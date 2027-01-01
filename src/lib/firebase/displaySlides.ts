import { doc, onSnapshot, serverTimestamp, setDoc, type FirestoreError, type Unsubscribe } from 'firebase/firestore'
import { auth, db } from '../firebase'
import { ensureAdminAccess } from '../adminClient'
import { normalizeSlides, validateSlides, type DisplaySlide } from '../displaySlides'
import { isOfflineGuess, offlineError } from './offlineGuess'

const SLIDES_REF = doc(db, 'settings', 'slides')

export function subscribeDisplaySlides(onChange: (slides: DisplaySlide[]) => void, onError?: (error: FirestoreError) => void): Unsubscribe {
  return onSnapshot(SLIDES_REF, snapshot => {
    if (isOfflineGuess(snapshot, !snapshot.exists())) return onError?.(offlineError())
    onChange(normalizeSlides(snapshot.data()))
  }, onError)
}

export async function saveDisplaySlides(slides: DisplaySlide[]): Promise<void> {
  const validationError = validateSlides(slides)
  if (validationError) throw new Error(validationError)

  await auth.authStateReady()
  await ensureAdminAccess(auth.currentUser)
  await setDoc(SLIDES_REF, { slides: slides.map(({ key, enabled }) => ({ key, enabled })), updatedAt: serverTimestamp() })
}
