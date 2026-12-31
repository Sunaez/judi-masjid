/** @jest-environment jsdom */
import { deleteObject, getDownloadURL, uploadBytesResumable } from 'firebase/storage'
import { monthPeriod } from '../../timetableSchedule'
import { refreshPublicPages } from '../../refreshPublicPages'
import { uploadTimetable, type TimetableFile } from '../timetableStorage'

const mockSet = jest.fn()
const mockUpdate = jest.fn()
const mockCommit = jest.fn()
const january = monthPeriod(2027, 1)

jest.mock('../../firebase', () => ({ db: {} }))
jest.mock('../../refreshPublicPages', () => ({ refreshPublicPages: jest.fn() }))
jest.mock('firebase/app', () => ({ getApp: jest.fn() }))
jest.mock('firebase/firestore', () => ({
  collection: jest.fn(),
  doc: jest.fn((_db, _name, id = 'abc123') => ({ id })),
  writeBatch: () => ({ set: mockSet, update: mockUpdate, commit: mockCommit }),
  serverTimestamp: jest.fn(() => 'now'),
}))
jest.mock('firebase/storage', () => ({
  getStorage: jest.fn(),
  ref: jest.fn((_storage, path) => ({ path })),
  uploadBytesResumable: jest.fn(),
  getDownloadURL: jest.fn(),
  deleteObject: jest.fn(),
}))

const file = () => new File(['image bytes'], 'January 2027.png', { type: 'image/png' })
const task = (result: Promise<unknown>) => Object.assign(result, { on: jest.fn() })
const storageError = (code: string, status: number) => Object.assign(new Error(code), { code, status })
const saved = () => mockSet.mock.calls[0][1]

beforeEach(() => {
  jest.clearAllMocks()
  jest.spyOn(console, 'warn').mockImplementation(() => {})
  mockCommit.mockResolvedValue(undefined)
  ;(deleteObject as jest.Mock).mockResolvedValue(undefined)
  ;(getDownloadURL as jest.Mock).mockResolvedValue('https://storage.test/abc123.png')
})
afterEach(() => jest.restoreAllMocks())

it('saves to Storage and keeps only the URL in Firestore', async () => {
  ;(uploadBytesResumable as jest.Mock).mockReturnValue(task(Promise.resolve()))
  await uploadTimetable(file(), 'January 2027', january)
  expect(saved()).toMatchObject({ url: 'https://storage.test/abc123.png', storagePath: 'timetables/abc123.png', contentType: 'image/png' })
  expect(saved()).not.toHaveProperty('imageData')
})

it('saves the image in Firestore when the project has no Storage bucket', async () => {
  ;(uploadBytesResumable as jest.Mock).mockReturnValue(task(Promise.reject(storageError('storage/unknown', 404))))
  const onProgress = jest.fn()
  await uploadTimetable(file(), 'January 2027', january, [], onProgress)
  expect(saved()).toEqual({
    originalName: 'January 2027.png',
    label: 'January 2027',
    size: 11,
    contentType: 'image/png',
    imageData: `data:image/png;base64,${Buffer.from('image bytes').toString('base64')}`,
    ...january,
    archived: false,
    uploadedAt: 'now',
  })
  expect(onProgress).toHaveBeenLastCalledWith(100)
})

it.each([['storage/unauthorized', 403], ['storage/unknown', 500]])('reports %s (%i) instead of falling back', async (code, status) => {
  ;(uploadBytesResumable as jest.Mock).mockReturnValue(task(Promise.reject(storageError(code, status))))
  await expect(uploadTimetable(file(), 'January 2027', january)).rejects.toMatchObject({ code })
  expect(mockCommit).not.toHaveBeenCalled()
})

it('removes the uploaded file if the record cannot be saved', async () => {
  ;(uploadBytesResumable as jest.Mock).mockReturnValue(task(Promise.resolve()))
  mockCommit.mockRejectedValue(new Error('denied'))
  await expect(uploadTimetable(file(), 'January 2027', january)).rejects.toThrow('denied')
  expect(deleteObject).toHaveBeenCalledWith({ path: 'timetables/abc123.png' })
})

it('archives only the timetable it replaces, and refreshes the website', async () => {
  ;(uploadBytesResumable as jest.Mock).mockReturnValue(task(Promise.resolve()))
  const existing = [
    { id: 'jan-old', label: 'January 2027 timetable' }, // from before scheduling: read from its label
    { id: 'feb', label: 'February', ...monthPeriod(2027, 2) },
    { id: 'unknown', label: 'New one' },
  ] as TimetableFile[]
  await uploadTimetable(file(), 'January 2027', january, existing)
  expect(mockUpdate.mock.calls).toEqual([[{ id: 'jan-old' }, { archived: true }]])
  expect(refreshPublicPages).toHaveBeenCalled()
})
