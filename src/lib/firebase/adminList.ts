import { doc, getDocFromServer } from 'firebase/firestore';
import { db } from '../firebase';

/** Whether the account has its own entry in `admins`. Asks the server: a remembered answer may be out of date. */
export async function isOnAdminList(uid: string): Promise<boolean> {
  return (await getDocFromServer(doc(db, 'admins', uid))).exists();
}
