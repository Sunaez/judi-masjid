#!/usr/bin/env node
// Moves timetable images that are stored as base64 in Firestore (timetables/{id}.imageData)
// into Firebase Storage, then saves the download URL on the document and removes imageData.
//
//   node scripts/migrate-timetables-to-storage.mjs --dry-run   # list what would change
//   node scripts/migrate-timetables-to-storage.mjs             # migrate
//
// Needs the Firebase Admin credentials from .env.example (FIREBASE_PROJECT_ID,
// FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY) and NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET in the
// environment. Safe to run more than once: documents that already have a URL are skipped.
import { cert, initializeApp } from 'firebase-admin/app'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'
import { getDownloadURL, getStorage } from 'firebase-admin/storage'

const dryRun = process.argv.includes('--dry-run')
const { FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY, NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET } = process.env
const missing = Object.entries({ FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY, NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET })
  .filter(([, value]) => !value?.trim()).map(([name]) => name)
if (missing.length) {
  console.error(`Missing environment variables: ${missing.join(', ')}`)
  process.exit(1)
}

initializeApp({
  credential: cert({ projectId: FIREBASE_PROJECT_ID, clientEmail: FIREBASE_CLIENT_EMAIL, privateKey: FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n') }),
  storageBucket: NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
})
const db = getFirestore()
const bucket = getStorage().bucket()

// Same naming as src/lib/firebase/timetableStorage.ts.
function downloadName(label, contentType) {
  const slug = String(label ?? '').trim().replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'Monthly'
  return `Al-Judi-Timetable-${slug}.${contentType === 'image/png' ? 'png' : 'jpg'}`
}

const snapshot = await db.collection('timetables').get()
let migrated = 0
for (const doc of snapshot.docs) {
  const data = doc.data()
  if (data.url || typeof data.imageData !== 'string') continue
  const match = data.imageData.match(/^data:(image\/(?:png|jpe?g));base64,(.+)$/)
  if (!match) {
    console.warn(`skip ${doc.id} (${data.label}): imageData is not a PNG/JPEG data URL`)
    continue
  }
  const contentType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1]
  const storagePath = `timetables/${doc.id}.${contentType === 'image/png' ? 'png' : 'jpg'}`
  const bytes = Buffer.from(match[2], 'base64')
  console.log(`${dryRun ? 'would migrate' : 'migrating'} ${doc.id} "${data.label}" (${Math.round(bytes.length / 1024)} KB) → ${storagePath}`)
  if (dryRun) continue

  const file = bucket.file(storagePath)
  await file.save(bytes, {
    contentType,
    metadata: {
      contentDisposition: `attachment; filename="${downloadName(data.label, contentType)}"`,
      cacheControl: 'public, max-age=86400',
    },
  })
  const url = await getDownloadURL(file)
  await doc.ref.update({ url, storagePath, contentType, size: bytes.length, imageData: FieldValue.delete() })
  migrated++
}
console.log(dryRun ? 'Dry run: nothing changed.' : `Migrated ${migrated} timetable(s).`)
