// Regenerates the pre-rendered public pages straight after an admin changes prayer times
// or the Jumu'ah times,
// instead of waiting up to 10 minutes. Only admins may call it: a valid Firebase ID token for an
// account in ADMIN_UIDS or listed in `admins` (see firestore.rules).
import { revalidatePath, revalidateTag } from 'next/cache'
import { NextResponse } from 'next/server'

import { ADMIN_UIDS } from '@/lib/adminUids'
import { FirebaseAdminConfigError, getFirebaseAdminAuth, getFirebaseAdminFirestore } from '@/lib/firebaseAdmin'
import { SITE_SETTINGS_CACHE_TAG } from '@/lib/server/siteSettings'
import { PRAYER_TIMES_CACHE_TAG } from '@/lib/server/prayerTimes'

export async function POST(request: Request) {
  const token = request.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1]
  if (!token) {
    return NextResponse.json({ error: 'Sign in to refresh the public pages.' }, { status: 401 })
  }

  let uid: string
  try {
    uid = (await getFirebaseAdminAuth().verifyIdToken(token)).uid
  } catch (error) {
    if (error instanceof FirebaseAdminConfigError) {
      // Without Admin SDK credentials the pages still refresh on their 10-minute schedule.
      return NextResponse.json({ error: error.message, code: error.code }, { status: 503 })
    }
    return NextResponse.json({ error: 'Your sign-in could not be verified.' }, { status: 401 })
  }

  try {
    if (!ADMIN_UIDS.includes(uid) && !(await getFirebaseAdminFirestore().doc(`admins/${uid}`).get()).exists) {
      return NextResponse.json({ error: 'Only an admin can refresh the public pages.' }, { status: 403 })
    }
  } catch (error) {
    console.error('[revalidate] could not read the admin list:', error)
    return NextResponse.json({ error: 'Your admin access could not be checked.' }, { status: 503 })
  }

  revalidateTag(PRAYER_TIMES_CACHE_TAG)
  revalidateTag(SITE_SETTINGS_CACHE_TAG)
  revalidatePath('/', 'layout')
  return NextResponse.json({ revalidated: true })
}
