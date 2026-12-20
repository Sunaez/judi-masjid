// src/lib/firebase/timetableStorage.ts
// Timetable images live in Firebase Storage (timetables/…); Firestore keeps only the
// download URL, label and file details. Older documents stored the image itself as a base64
// data URL in `imageData`: those still show in the admin list until they are migrated
// (scripts/migrate-timetables-to-storage.mjs), but the public site never reads that field.
import {
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  getDocs,
  query,
  orderBy,
  where,
  serverTimestamp,
  type Timestamp,
} from 'firebase/firestore';
import { getApp } from 'firebase/app';
import { deleteObject, getDownloadURL, getStorage, ref, uploadBytesResumable } from 'firebase/storage';
import { db } from '../firebase';
import { refreshPublicPages } from '../refreshPublicPages';

// ---------- Types ----------

export interface TimetableFile {
  id: string;
  originalName: string;
  /** Firebase Storage download URL. */
  url?: string;
  /** Storage object path, e.g. timetables/abc123.jpg. */
  storagePath?: string;
  /** Legacy: base64 data URL from before timetables moved to Storage. */
  imageData?: string;
  contentType: string;
  size: number;
  label: string;
  archived: boolean;
  active: boolean;
  uploadedAt: Timestamp;
}

/** Where to show or download a timetable from: its Storage URL, or the legacy data URL. */
export function timetableSrc(timetable: Pick<TimetableFile, 'url' | 'imageData'>): string {
  return timetable.url ?? timetable.imageData ?? '';
}

// ---------- Constants ----------

const COLLECTION = 'timetables';
const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/jpg'];
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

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

// ---------- Upload ----------

/** "Al-Judi-Timetable-December-2026.jpg": the name visitors' browsers save the file as. */
export function timetableDownloadName(label: string, contentType: string): string {
  const slug = label.trim().replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'Monthly';
  return `Al-Judi-Timetable-${slug}.${contentType === 'image/png' ? 'png' : 'jpg'}`;
}

export async function uploadTimetable(
  file: File,
  label: string,
  onProgress?: (progress: number) => void
): Promise<TimetableFile> {
  const contentType = file.type === 'image/jpg' ? 'image/jpeg' : file.type;
  const docRef = doc(collection(db, COLLECTION));
  const storagePath = `${COLLECTION}/${docRef.id}.${contentType === 'image/png' ? 'png' : 'jpg'}`;
  const objectRef = ref(getStorage(getApp()), storagePath);

  const task = uploadBytesResumable(objectRef, file, {
    contentType,
    // Makes the link download (with a readable name) instead of opening the image.
    contentDisposition: `attachment; filename="${timetableDownloadName(label, contentType)}"`,
    cacheControl: 'public, max-age=86400',
  });
  task.on('state_changed', (snapshot) => {
    if (snapshot.totalBytes) onProgress?.(Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 90));
  });
  await task;
  const url = await getDownloadURL(objectRef);

  const record = {
    originalName: file.name,
    url,
    storagePath,
    contentType,
    size: file.size,
    label,
    archived: false,
    active: false,
  };
  await setDoc(docRef, { ...record, uploadedAt: serverTimestamp() }).catch(async (error) => {
    // Don't leave an orphaned file in Storage if the record can't be written.
    await deleteObject(objectRef).catch(() => {});
    throw error;
  });
  onProgress?.(100);

  return { id: docRef.id, ...record, uploadedAt: null as unknown as Timestamp };
}

// ---------- List ----------

export async function getTimetables(): Promise<TimetableFile[]> {
  const q = query(collection(db, COLLECTION), orderBy('uploadedAt', 'desc'));
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as TimetableFile));
}

export async function getActiveTimetable(): Promise<TimetableFile | null> {
  const q = query(
    collection(db, COLLECTION),
    where('active', '==', true),
    where('archived', '==', false)
  );
  const snapshot = await getDocs(q);
  if (snapshot.empty) return null;
  const d = snapshot.docs[0];
  return { id: d.id, ...d.data() } as TimetableFile;
}

// ---------- Set Active ----------

export async function setActiveTimetable(id: string): Promise<void> {
  // Deactivate all current active timetables
  const q = query(collection(db, COLLECTION), where('active', '==', true));
  const snapshot = await getDocs(q);
  const updates = snapshot.docs.map((d) => updateDoc(d.ref, { active: false }));
  await Promise.all(updates);

  // Activate the selected one
  await updateDoc(doc(db, COLLECTION, id), { active: true, archived: false });
  void refreshPublicPages();
}

// ---------- Archive / Restore ----------

export async function archiveTimetable(id: string): Promise<void> {
  await updateDoc(doc(db, COLLECTION, id), { archived: true, active: false });
  void refreshPublicPages();
}

export async function restoreTimetable(id: string): Promise<void> {
  await updateDoc(doc(db, COLLECTION, id), { archived: false });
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
  if (timetable.active) void refreshPublicPages();
}

// ---------- Helpers ----------

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
