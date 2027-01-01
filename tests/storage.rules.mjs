import { readFile } from 'node:fs/promises';
import { after, before, test } from 'node:test';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, setDoc } from 'firebase/firestore';
import { deleteObject, getBytes, ref, uploadBytes } from 'firebase/storage';

const rules = name => readFile(new URL(`../${name}`, import.meta.url), 'utf8');
const image = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
const jpeg = { contentType: 'image/jpeg' };

let environment;
before(async () => {
  environment = await initializeTestEnvironment({
    projectId: 'demo-judi-masjid',
    firestore: { rules: await rules('firestore.rules') },
    storage: { rules: await rules('storage.rules') },
  });
  await environment.withSecurityRulesDisabled(context => setDoc(doc(context.firestore(), 'admins/listed-admin'), { name: 'Test admin' }));
});
after(async () => { await environment?.cleanup(); });

const fileAs = (uid, path) =>
  ref((uid ? environment.authenticatedContext(uid) : environment.unauthenticatedContext()).storage(), path);

test('only a listed admin can upload or delete a timetable; anyone can see it', async () => {
  const path = 'timetables/january.jpg';
  await assertFails(uploadBytes(fileAs(null, path), image, jpeg));
  await assertFails(uploadBytes(fileAs('signed-up-stranger', path), image, jpeg));
  await assertSucceeds(uploadBytes(fileAs('listed-admin', path), image, jpeg));
  await assertSucceeds(getBytes(fileAs(null, path)));
  await assertFails(deleteObject(fileAs('signed-up-stranger', path)));
  await assertSucceeds(deleteObject(fileAs('listed-admin', path)));
});

test('the admin named in the rules can upload and delete without a document in `admins`', async () => {
  const file = fileAs('lNWKT65rGtVkcdoAEes12BBYCY12', 'timetables/february.jpg');
  await assertSucceeds(uploadBytes(file, image, jpeg));
  await assertSucceeds(deleteObject(file));
});

test('even an admin can only upload PNG or JPEG images up to 5 MB, in the timetables folder', async () => {
  await assertFails(uploadBytes(fileAs('listed-admin', 'timetables/page.html'), image, { contentType: 'text/html' }));
  await assertFails(uploadBytes(fileAs('listed-admin', 'timetables/drawing.svg'), image, { contentType: 'image/svg+xml' }));
  await assertFails(uploadBytes(fileAs('listed-admin', 'timetables/huge.jpg'), new Uint8Array(5 * 1024 * 1024 + 1), jpeg));
  await assertFails(uploadBytes(fileAs('listed-admin', 'elsewhere/january.jpg'), image, jpeg));
});
