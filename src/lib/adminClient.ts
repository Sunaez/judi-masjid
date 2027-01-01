import type { User } from 'firebase/auth';

export class AdminAccessError extends Error {
  constructor(
    message: string,
    readonly code = 'ADMIN_ACCESS_FAILED',
    readonly help: string[] = [],
    readonly status = 0
  ) {
    super(message);
    this.name = 'AdminAccessError';
  }
}

/** The account already found on the admin list, so moving between admin pages doesn't ask again. */
let confirmedUid: string | null = null;

/** Reads the account's own entry in `admins`. Firebase is loaded on demand: most callers only need the types. */
async function isOnAdminList(uid: string): Promise<boolean> {
  const [{ doc, getDocFromServer }, { db }] = await Promise.all([
    import('firebase/firestore'),
    import('./firebase'),
  ]);
  return (await getDocFromServer(doc(db, 'admins', uid))).exists();
}

/**
 * Resolves only for an account listed in `admins` (see firestore.rules, which is what actually
 * protects the data). Throws ADMIN_NOT_LISTED when the account isn't on the list, and
 * ADMIN_CHECK_FAILED when the list couldn't be read, which says nothing about the account.
 */
export async function ensureAdminAccess(
  user: User | null | undefined
): Promise<void> {
  if (!user?.uid) {
    throw new AdminAccessError(
      'You must sign in with an admin account.',
      'ADMIN_AUTH_REQUIRED',
      ['Sign in with the email and password of your admin account.']
    );
  }
  if (user.uid === confirmedUid) return;

  let isListed: boolean;
  try {
    isListed = await isOnAdminList(user.uid);
  } catch (error) {
    console.error('Could not read the admin list:', error);
    throw new AdminAccessError(
      'Your admin access could not be checked.',
      'ADMIN_CHECK_FAILED',
      ['Check your internet connection, then try again.']
    );
  }
  if (!isListed) {
    throw new AdminAccessError(
      'This account is not an admin of the masjid website.',
      'ADMIN_NOT_LISTED',
      [
        'If it should be, ask whoever looks after the Firebase project to open Firebase Console > Firestore Database.',
        `They add a document to the "admins" collection with this ID: ${user.uid}`,
      ]
    );
  }
  confirmedUid = user.uid;
}
