import { readFile } from 'node:fs/promises';
import { after, before, test } from 'node:test';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc, writeBatch } from 'firebase/firestore';

let environment;
before(async () => {
  environment = await initializeTestEnvironment({
    projectId: 'demo-judi-masjid',
    firestore: { rules: await readFile(new URL('../firestore.rules', import.meta.url), 'utf8') },
  });
  // Admins are added in Firebase Console, which the rules don't apply to.
  await environment.withSecurityRulesDisabled(context => setDoc(doc(context.firestore(), 'admins/listed-admin'), { name: 'Test admin' }));
});
after(async () => { await environment?.cleanup(); });

for (const path of [
  'settings/donation', 'settings/slideshow', 'settings/slides', 'settings/eidPrayer', 'state/slideshow',
  'messages/example', 'messages/example/conditions/weather',
  'prayerTimes/2026/09/06', 'weather/current', 'timetables/example',
  'future/example/nested/document',
]) {
  test(`${path}: anyone can read, only a listed admin can write`, async () => {
    const guestRef = doc(environment.unauthenticatedContext().firestore(), path);
    const strangerRef = doc(environment.authenticatedContext('signed-up-stranger').firestore(), path);
    const adminRef = doc(environment.authenticatedContext('listed-admin').firestore(), path);
    for (const ref of [guestRef, strangerRef]) await assertFails(setDoc(ref, { currentAmount: 100, totalAmount: 200 }));
    await assertSucceeds(setDoc(adminRef, { currentAmount: 100, totalAmount: 200 }));
    for (const ref of [guestRef, strangerRef]) {
      await assertSucceeds(getDoc(ref));
      await assertFails(updateDoc(ref, { currentAmount: 150 }));
      await assertFails(deleteDoc(ref));
    }
    await assertSucceeds(updateDoc(adminRef, { currentAmount: 150 }));
    await assertSucceeds(deleteDoc(adminRef));
  });
}

// Named in the rules themselves (see src/lib/adminUids.ts), so it has no document in `admins`.
const BUILT_IN_ADMIN = 'lNWKT65rGtVkcdoAEes12BBYCY12';

test('the admin named in the rules can write without a document, but not change the admin list', async () => {
  const db = environment.authenticatedContext(BUILT_IN_ADMIN).firestore();
  await assertSucceeds(setDoc(doc(db, 'settings/donation'), { currentAmount: 100, totalAmount: 200 }));
  await assertSucceeds(deleteDoc(doc(db, 'settings/donation')));
  await assertFails(setDoc(doc(db, `admins/${BUILT_IN_ADMIN}`), { name: 'Me' }));
  // UIDs are compared exactly, capitals included.
  const similar = environment.authenticatedContext(BUILT_IN_ADMIN.toLowerCase()).firestore();
  await assertFails(setDoc(doc(similar, 'settings/donation'), { currentAmount: 1 }));
});

test('signed-out batches cannot bypass document permissions', async () => {
  const db = environment.unauthenticatedContext().firestore();
  const batch = writeBatch(db);
  batch.set(doc(db, 'settings/donation'), { currentAmount: 1, totalAmount: 2 });
  batch.set(doc(db, 'messages/batch'), { text: 'Unauthorized' });
  await assertFails(batch.commit());
});

test('the admin list cannot be changed or read through the website, even by an admin', async () => {
  for (const uid of ['signed-up-stranger', 'listed-admin']) {
    const db = environment.authenticatedContext(uid).firestore();
    await assertFails(setDoc(doc(db, 'admins/signed-up-stranger'), { name: 'Me' }));
    await assertFails(setDoc(doc(db, 'admins/signed-up-stranger/nested/document'), { name: 'Me' }));
    await assertFails(deleteDoc(doc(db, 'admins/listed-admin')));
    await assertFails(getDocs(collection(db, 'admins')));
  }
});

test('an account can look up only its own place on the admin list', async () => {
  const stranger = environment.authenticatedContext('signed-up-stranger').firestore();
  await assertSucceeds(getDoc(doc(stranger, 'admins/signed-up-stranger')));
  await assertFails(getDoc(doc(stranger, 'admins/listed-admin')));
  await assertSucceeds(getDoc(doc(environment.authenticatedContext('listed-admin').firestore(), 'admins/listed-admin')));
  await assertFails(getDoc(doc(environment.unauthenticatedContext().firestore(), 'admins/listed-admin')));
});

test('anyone can list a public collection', async () => {
  await assertSucceeds(getDocs(collection(environment.unauthenticatedContext().firestore(), 'messages')));
  await assertSucceeds(getDocs(collection(environment.unauthenticatedContext().firestore(), 'prayerTimes/2026/09')));
});
