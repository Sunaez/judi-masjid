// Messages for the display. The rules are saved on the message itself; older messages keep theirs
// in a `conditions` subcollection until they are next saved in the admin.
import {
  collection, deleteField, doc, getDoc, getDocs, onSnapshot, orderBy, query, serverTimestamp, setDoc, updateDoc, writeBatch,
  type DocumentData, type DocumentSnapshot, type QuerySnapshot,
} from 'firebase/firestore'
import type { ConditionData, MessageData } from '@/app/display/Components/Rotator/types'
import { db } from '@/lib/firebase'
import { isOfflineGuess, offlineError } from './offlineGuess'

export interface SavedMessage extends MessageData {
  id: string
  conditions: ConditionData[]
}

/** A message's rules, from either place. They are not checked here. */
export async function readConditions(message: Pick<DocumentSnapshot<DocumentData>, 'ref' | 'data'>): Promise<unknown[]> {
  const conditions: unknown = message.data()?.conditions
  if (conditions !== undefined) {
    // Unreadable rules must stop the message, not leave it with none (which means "always").
    return Array.isArray(conditions) ? conditions : [conditions]
  }
  return (await getDocs(collection(message.ref, 'conditions'))).docs.map(condition => condition.data())
}

/** Every message, newest first, kept up to date. */
export function subscribeMessages(onChange: (messages: SavedMessage[]) => void, onError: (error: Error) => void): () => void {
  let latest = 0
  let stopped = false
  // Old rules only change when their message is re-saved, so they are read once.
  const oldRules = new Map<string, unknown[]>()
  const load = async (snapshot: QuerySnapshot<DocumentData>) => {
    const version = ++latest
    try {
      const messages = await Promise.all(snapshot.docs.map(async message => {
        const data = message.data()
        let conditions = data.conditions === undefined ? oldRules.get(message.id) : undefined
        if (!conditions) {
          conditions = await readConditions(message)
          if (data.conditions === undefined) oldRules.set(message.id, conditions)
        }
        return { ...data, id: message.id, conditions } as SavedMessage
      }))
      if (!stopped && version === latest) onChange(messages)
    } catch (error) {
      if (!stopped && version === latest) onError(error as Error)
    }
  }
  const unsubscribe = onSnapshot(query(collection(db, 'messages'), orderBy('createdAt', 'desc')), snapshot => {
    if (isOfflineGuess(snapshot, snapshot.empty)) onError(offlineError())
    else void load(snapshot)
  }, onError)
  return () => { stopped = true; unsubscribe() }
}

export async function getMessage(id: string): Promise<SavedMessage | null> {
  const message = await getDoc(doc(db, 'messages', id))
  if (!message.exists()) return null
  return { ...message.data(), id, conditions: await readConditions(message) } as SavedMessage
}

/** Save the message and its rules in one step. Without an id it is a new message. */
export async function saveMessage(id: string | null, message: MessageData & { conditions: ConditionData[] }): Promise<string> {
  if (!id) {
    const created = doc(collection(db, 'messages'))
    await setDoc(created, { ...message, createdAt: serverTimestamp() })
    return created.id
  }
  const ref = doc(db, 'messages', id)
  const old = await getDocs(collection(ref, 'conditions'))
  const batch = writeBatch(db)
  // Fields that no longer apply (another kind's text, a date taken off) must go, not linger.
  const cleared = Object.fromEntries(['quran', 'hadith', 'other', 'startDate', 'endDate'].filter(key => !(key in message)).map(key => [key, deleteField()]))
  batch.update(ref, { ...message, ...cleared })
  old.docs.forEach(condition => batch.delete(condition.ref))
  await batch.commit()
  return id
}

export const setMessageEnabled = (id: string, enabled: boolean) => updateDoc(doc(db, 'messages', id), { enabled })

/** Delete a message. The returned function puts it back exactly as it was. */
export async function deleteMessage(id: string): Promise<() => Promise<void>> {
  const ref = doc(db, 'messages', id)
  const [message, old] = await Promise.all([getDoc(ref), getDocs(collection(ref, 'conditions'))])
  const batch = writeBatch(db)
  old.docs.forEach(condition => batch.delete(condition.ref))
  batch.delete(ref)
  await batch.commit()
  return async () => {
    const data = message.data()
    if (data) await setDoc(ref, { ...data, conditions: data.conditions ?? old.docs.map(condition => condition.data()) })
  }
}
