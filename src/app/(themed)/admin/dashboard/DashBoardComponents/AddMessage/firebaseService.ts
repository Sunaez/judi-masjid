// src/app/(themed)/admin/dashboard/DashBoardComponents/AddMessage/firebaseService.ts
import { db } from '@/lib/firebase';
import {
  collection,
  doc,
  serverTimestamp,
  writeBatch,
  DocumentReference,
} from 'firebase/firestore';
import type { MessageData, ConditionData } from './types';

/**
 * Creates a message and its conditions (messages/{msgId}/conditions) in one step, so the
 * display never sees the message without the rules for when to show it.
 */
export async function saveMessageWithConditions(
  messagePayload: Omit<MessageData, 'conditions'>,
  conditions: ConditionData[]
): Promise<DocumentReference> {
  const msgRef = doc(collection(db, 'messages'));
  const batch = writeBatch(db);
  batch.set(msgRef, { ...messagePayload, createdAt: serverTimestamp() });
  for (const condition of conditions) batch.set(doc(collection(msgRef, 'conditions')), condition);
  await batch.commit();
  return msgRef;
}
