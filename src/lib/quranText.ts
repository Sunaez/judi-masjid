// Verse text for a message: Uthmani Arabic, and the Saheeh International English.
const SOURCE = 'https://api.alquran.cloud/v1/ayah'
const TIMEOUT_MS = 15_000
/** More than this can't be read in the time a message is on screen. */
export const MAX_VERSES = 10

interface Verse { arabic: string; english: string }

async function fetchVerse(surah: string, ayah: number): Promise<Verse> {
  const response = await fetch(`${SOURCE}/${surah}:${ayah}/editions/quran-uthmani,en.sahih`, { signal: AbortSignal.timeout(TIMEOUT_MS) })
  if (!response.ok) throw new Error(`Verse ${surah}:${ayah} returned ${response.status}`)
  const { data } = await response.json() as { data?: { text?: unknown }[] }
  const [arabic, english] = [data?.[0]?.text, data?.[1]?.text]
  if (typeof arabic !== 'string' || typeof english !== 'string') throw new Error(`Verse ${surah}:${ayah} came back without its text`)
  return { arabic: arabic.replace(/^\uFEFF/, '').trim(), english: english.trim() }
}

/** All of the verses, or an error: never a passage with one missing from the middle. */
export async function fetchVerses(surah: string, from: number, to: number): Promise<Verse> {
  const verses = await Promise.all(Array.from({ length: to - from + 1 }, (_, index) => fetchVerse(surah, from + index)))
  return {
    arabic: verses.map(verse => `${verse.arabic}.`).join('\n'),
    // Most verses have their own punctuation already.
    english: verses.map(verse => (/[\p{L}\])]$/u.test(verse.english) ? `${verse.english}.` : verse.english)).join('\n'),
  }
}
