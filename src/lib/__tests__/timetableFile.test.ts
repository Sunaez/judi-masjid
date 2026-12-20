import { contentDisposition, timetableFileName, timetableHref } from '../timetableFile'

describe('timetable file name', () => {
  it('uses the name of the file uploaded in admin, as uploaded', () => {
    expect(timetableFileName('December 2026 Timetable.jpg', 'Dec', 'image/jpeg')).toBe('December 2026 Timetable.jpg')
    expect(timetableFileName('Ramadan-2027.JPEG', 'Ramadan', 'image/jpeg')).toBe('Ramadan-2027.JPEG')
    expect(timetableFileName('jan.png', 'January', 'image/png')).toBe('jan.png')
  })

  it('gives an older upload (re-encoded as JPEG) a .jpg extension', () => {
    expect(timetableFileName('March 2026.png', 'March', 'image/jpeg')).toBe('March 2026.jpg')
  })

  it('falls back to the label when a record has no file name', () => {
    expect(timetableFileName(undefined, 'February 2027', 'image/jpeg')).toBe('February 2027.jpg')
    expect(timetableFileName('', '', 'image/png')).toBe('Timetable.png')
  })

  it('removes paths, quotes and control characters', () => {
    expect(timetableFileName('C:\\Users\\me\\Desktop\\"April".jpg', 'x', 'image/jpeg')).toBe('April.jpg')
    expect(timetableFileName('a\r\nb.jpg', 'x', 'image/jpeg')).toBe('ab.jpg')
  })

  it('keeps Kurdish and Arabic names for browsers that read filename*', () => {
    const header = contentDisposition('attachment', 'خشتەی رەمەزان.jpg')
    expect(header).toMatch(/^attachment; filename="[ -~]+"; filename\*=UTF-8''/)
    expect(decodeURIComponent(header.split("UTF-8''")[1])).toBe('خشتەی رەمەزان.jpg')
  })

  it('versions the link by document id', () => {
    expect(timetableHref('abc', true)).toBe('/timetable?v=abc&download=1')
  })
})
