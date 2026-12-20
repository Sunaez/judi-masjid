// Shared by the admin upload code, the /timetable route and the migration script's naming.

/** Where the public site links to the active timetable (same origin, so `download` works). */
export function timetableHref(version: string, download = false): string {
  const params = new URLSearchParams({ v: version })
  if (download) params.set('download', '1')
  return `/timetable?${params}`
}

/** "Al-Judi-Timetable-December-2026.jpg": the name visitors' browsers save the file as. */
export function timetableDownloadName(label: string, contentType: string): string {
  const slug = label.trim().replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'Monthly'
  return `Al-Judi-Timetable-${slug}.${contentType === 'image/png' ? 'png' : 'jpg'}`
}
