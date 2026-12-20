// Asks the server to regenerate the pre-rendered public pages after an admin edit.
// Best effort: if it fails, the pages still refresh within 10 minutes on their own.
import { auth } from './firebase'

export async function refreshPublicPages(): Promise<void> {
  if (typeof window === 'undefined') return
  const user = auth?.currentUser
  if (!user) return

  try {
    const token = await user.getIdToken()
    const response = await fetch('/api/revalidate', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    })
    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as { error?: string }
      console.warn('[refreshPublicPages] the public pages were not refreshed:', body.error ?? response.status)
    }
  } catch (error) {
    console.warn('[refreshPublicPages] the public pages were not refreshed:', error)
  }
}
