/**
 * Accounts that are always admins, by Firebase User UID. A UID only names an account; it cannot be
 * used to sign in. The same list is in firestore.rules and storage.rules, which are what protect
 * the data: change all three together (a test checks) and publish the rules.
 * Other admins are added in Firebase Console, in the `admins` collection, without changing code.
 */
export const ADMIN_UIDS: readonly string[] = ['lNWKT65rGtVkcdoAEes12BBYCY12']
