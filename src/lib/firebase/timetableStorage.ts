// src/lib/firebase/timetableStorage.ts
// Timetable images live in Firebase Storage (timetables/…); Firestore keeps only the
// download URL, label and file details. If the project has no Storage bucket (creating one
// needs the Blaze plan), the image is saved on the Firestore document instead, as a base64
// data URL in `imageData`. The website's /timetable route serves both kinds, and
// scripts/migrate-timetables-to-storage.mjs moves the second kind to Storage.
import {
  collection,
  doc,
  updateDoc,
  deleteDoc,
  getDocs,
  query,
  orderBy,
  serverTimestamp,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { getApp } from 'firebase/app';
import { deleteObject, getDownloadURL, getStorage, ref, uploadBytesResumable } from 'firebase/storage';
import { db } from '../firebase';
import { refreshPublicPages } from '../refreshPublicPages';
import { isOfflineGuess, offlineError } from './offlineGuess';
import { contentDisposition, timetableFileName } from '../timetableFile';
import { isReplacedBy, periodOf, type TimetableKind, type TimetablePeriod } from '../timetableSchedule';

// ---------- Types ----------

export interface TimetableFile {
  id: string;
  originalName: string;
  /** Firebase Storage download URL. */
  url?: string;
  /** Storage object path, e.g. timetables/abc123.jpg. */
  storagePath?: string;
  /** Base64 data URL, for timetables saved without a Storage bucket. */
  imageData?: string;
  contentType: string;
  size: number;
  label: string;
  /** The days it is shown (YYYY-MM-DD); missing on uploads from before scheduling. */
  kind?: TimetableKind;
  startDate?: string;
  endDate?: string;
  archived: boolean;
  uploadedAt: Timestamp;
}

/** Where to show or download a timetable from: its Storage URL, or the data URL in Firestore. */
export function timetableSrc(timetable: Pick<TimetableFile, 'url' | 'imageData'>): string {
  return timetable.url ?? timetable.imageData ?? '';
}

// ---------- Constants ----------

const COLLECTION = 'timetables';
const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/jpg'];
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB
// A Firestore document holds at most 1 MiB, so keep the data URL safely below that.
const MAX_DATA_URL_LENGTH = 900 * 1024;

// ---------- Validation ----------

export function validateFile(file: File): string | null {
  if (!ALLOWED_TYPES.includes(file.type)) {
    return 'Invalid file type. Only PNG, JPG, and JPEG files are allowed.';
  }
  if (file.size > MAX_FILE_SIZE) {
    return `File is too large. Maximum size is ${MAX_FILE_SIZE / (1024 * 1024)}MB.`;
  }
  return null;
}

// ---------- Saving in Firestore (no Storage bucket) ----------

/** True when the upload failed because the project has no Storage bucket, not for any other reason. */
function isBucketMissing(error: unknown): boolean {
  const { code, status } = (error ?? {}) as { code?: string; status?: number };
  // The SDK has no code of its own for a missing bucket: uploads get storage/unknown with HTTP 404.
  return code === 'storage/no-default-bucket' || (code === 'storage/unknown' && status === 404);
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Failed to load image'));
    image.src = src;
  });
}

/** The file unchanged if it fits in a Firestore document, otherwise re-encoded as a smaller JPEG. */
async function toFirestoreDataUrl(file: File): Promise<string> {
  const original = await readAsDataUrl(file);
  if (original.length <= MAX_DATA_URL_LENGTH) return original;

  const image = await loadImage(original);
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Failed to process image');

  // Shrink only as far as needed: lower the quality a little first, then the dimensions.
  for (const scale of [1, 0.85, 0.7, 0.55, 0.4, 0.3]) {
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    context.fillStyle = '#fff'; // JPEG has no transparency
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.85, 0.75, 0.65]) {
      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      if (dataUrl.length <= MAX_DATA_URL_LENGTH) return dataUrl;
    }
  }
  throw new Error('Image is too large even after compression. Try a smaller image.');
}

// ---------- Upload ----------

/** Saves a timetable for the given days. Any of `existing` for the same days is replaced (archived). */
export async function uploadTimetable(
  file: File,
  label: string,
  { kind, startDate, endDate }: TimetablePeriod,
  existing: TimetableFile[] = [],
  onProgress?: (progress: number) => void
): Promise<TimetableFile> {
  const period = { kind, startDate, endDate };
  const docRef = doc(collection(db, COLLECTION));
  const details = { originalName: file.name, size: file.size, label, ...period, archived: false };

  let stored: Pick<TimetableFile, 'url' | 'storagePath' | 'imageData' | 'contentType'>;
  try {
    stored = await saveToStorage(file, label, docRef.id, onProgress);
  } catch (error) {
    if (!isBucketMissing(error)) throw error;
    console.warn('[timetableStorage] no Storage bucket; saving the image in Firestore instead');
    const imageData = await toFirestoreDataUrl(file);
    stored = { imageData, contentType: imageData.startsWith('data:image/png') ? 'image/png' : 'image/jpeg' };
    onProgress?.(90);
  }

  const record = { ...details, ...stored };
  const batch = writeBatch(db);
  batch.set(docRef, { ...record, uploadedAt: serverTimestamp() });
  for (const old of existing) {
    const oldPeriod = periodOf(old);
    if (!old.archived && oldPeriod && isReplacedBy(oldPeriod, period)) batch.update(doc(db, COLLECTION, old.id), { archived: true });
  }
  await batch.commit().catch(async (error) => {
    // Don't leave an orphaned file in Storage if the record can't be written.
    if (stored.storagePath) await deleteObject(ref(getStorage(getApp()), stored.storagePath)).catch(() => {});
    throw error;
  });
  onProgress?.(100);
  void refreshPublicPages();

  return { id: docRef.id, ...record, uploadedAt: null as unknown as Timestamp };
}

async function saveToStorage(file: File, label: string, id: string, onProgress?: (progress: number) => void) {
  const contentType = file.type === 'image/jpg' ? 'image/jpeg' : file.type;
  const storagePath = `${COLLECTION}/${id}.${contentType === 'image/png' ? 'png' : 'jpg'}`;
  const objectRef = ref(getStorage(getApp()), storagePath);

  const task = uploadBytesResumable(objectRef, file, {
    contentType,
    // Direct Storage links download under the uploaded file's own name.
    contentDisposition: contentDisposition('attachment', timetableFileName(file.name, label, contentType)),
    cacheControl: 'public, max-age=86400',
  });
  task.on(
    'state_changed',
    (snapshot) => {
      if (snapshot.totalBytes) onProgress?.(Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 90));
    },
    () => {} // reported by `await task`
  );
  await task;
  return { url: await getDownloadURL(objectRef), storagePath, contentType };
}

// ---------- List ----------

export async function getTimetables(): Promise<TimetableFile[]> {
  const q = query(collection(db, COLLECTION), orderBy('uploadedAt', 'desc'));
  const snapshot = await getDocs(q);
  if (isOfflineGuess(snapshot, snapshot.empty)) throw offlineError();
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as TimetableFile));
}

// ---------- Edit ----------

export async function updateTimetable(id: string, label: string, { kind, startDate, endDate }: TimetablePeriod): Promise<void> {
  await updateDoc(doc(db, COLLECTION, id), { label, kind, startDate, endDate });
  void refreshPublicPages();
}

// ---------- Archive / Restore ----------

export async function archiveTimetable(id: string): Promise<void> {
  await updateDoc(doc(db, COLLECTION, id), { archived: true });
  void refreshPublicPages();
}

export async function restoreTimetable(id: string): Promise<void> {
  await updateDoc(doc(db, COLLECTION, id), { archived: false });
  void refreshPublicPages();
}

// ---------- Delete ----------

export async function deleteTimetable(timetable: TimetableFile): Promise<void> {
  await deleteDoc(doc(db, COLLECTION, timetable.id));
  if (timetable.storagePath) {
    await deleteObject(ref(getStorage(getApp()), timetable.storagePath)).catch((error) => {
      // The record is gone either way; a leftover file is harmless.
      if (error?.code !== 'storage/object-not-found') console.warn('[timetableStorage] file not deleted:', error);
    });
  }
  if (!timetable.archived) void refreshPublicPages();
}

// ---------- Helpers ----------

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
