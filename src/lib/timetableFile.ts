// Shared by the admin upload code, the /timetable route and the public table.

/** Where the public site links to the active timetable (same origin, so `download` works). */
export function timetableHref(version: string, download = false): string {
  const params = new URLSearchParams({ v: version })
  if (download) params.set('download', '1')
  return `/timetable?${params}`
}

const EXTENSION = /\.(jpe?g|png)$/i

/**
 * The name visitors' browsers save the timetable as: the name of the file uploaded in admin
 * (stored as `originalName`), so each new timetable downloads under its own name. Falls back
 * to the label for records without one. Path separators, quotes and control characters are
 * removed, and the extension is made to match the image type.
 */
export function timetableFileName(originalName: string | undefined, label: string | undefined, contentType: string): string {
  const extension = contentType === 'image/png' ? '.png' : '.jpg'
  const clean = (value: string | undefined) =>
    (value ?? '').split(/[\\/]/).pop()!.replace(/[\u0000-\u001f\u007f"]/g, '').replace(/\s+/g, ' ').trim()

  const uploaded = clean(originalName)
  // Keep the uploaded name exactly when its extension already fits (".JPG", ".jpeg"...).
  const fits = contentType === 'image/png' ? /\.png$/i : /\.jpe?g$/i
  if (uploaded && fits.test(uploaded)) return uploaded
  // Older uploads were re-encoded as JPEG, so a ".png" name gets ".jpg".
  const base = (uploaded || clean(label) || 'Timetable').replace(EXTENSION, '')
  return `${base}${extension}`
}

/**
 * A Content-Disposition value that keeps non-ASCII names (e.g. Kurdish or Arabic) intact for
 * modern browsers (RFC 6266 filename*) with a plain ASCII fallback for older ones.
 */
export function contentDisposition(kind: 'inline' | 'attachment', fileName: string): string {
  const ascii = fileName.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_')
  const encoded = encodeURIComponent(fileName).replace(/['()*]/g, c => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)
  return `${kind}; filename="${ascii}"; filename*=UTF-8''${encoded}`
}
