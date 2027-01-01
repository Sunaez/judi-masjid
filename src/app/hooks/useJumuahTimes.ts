'use client';
// Live Jumu'ah times for the kiosk display. One Firestore listener is shared by every
// component that asks (the Welcome slide mounts and unmounts on each rotation), and the last
// value is kept in localStorage so the display shows the right time offline after a reload.
import { useSyncExternalStore } from 'react';
import { DEFAULT_JUMUAH_TIMES, normalizeJumuahTimes, type JumuahTimes } from '@/lib/jumuah';
import { recoveringSubscription } from '@/lib/recoveringSubscription';

const STORAGE_KEY = 'judi.display.jumuah.v1';

let current: JumuahTimes | null = null;
let listening = false;
const listeners = new Set<() => void>();

function readStored(): JumuahTimes {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? normalizeJumuahTimes(JSON.parse(raw)) : DEFAULT_JUMUAH_TIMES;
  } catch {
    return DEFAULT_JUMUAH_TIMES;
  }
}

function startListening() {
  if (listening) return;
  listening = true;
  // Loaded on demand so components that only need the defaults don't pull in Firebase.
  import('@/lib/firebase/jumuahSettings')
    .then(({ subscribeJumuahTimes }) => {
      // Never stopped: one listener serves the page for as long as it is open.
      recoveringSubscription<JumuahTimes>(
        subscribeJumuahTimes,
        times => {
          current = times;
          try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(times)); } catch { /* storage full or blocked */ }
          listeners.forEach(listener => listener());
        },
        error => console.warn("[useJumuahTimes] couldn't load the Jumu'ah times:", error),
      );
    })
    .catch(error => {
      listening = false;
      console.warn("[useJumuahTimes] couldn't load the Jumu'ah times:", error);
    });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  startListening();
  return () => { listeners.delete(listener); };
}

function getSnapshot(): JumuahTimes {
  if (!current) current = readStored();
  return current;
}

export function useJumuahTimes(): JumuahTimes {
  return useSyncExternalStore(subscribe, getSnapshot, () => DEFAULT_JUMUAH_TIMES);
}
