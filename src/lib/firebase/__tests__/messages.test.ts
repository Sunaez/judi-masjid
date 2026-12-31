import { getDoc, getDocs, onSnapshot, setDoc, writeBatch } from 'firebase/firestore'
import { deleteMessage, readConditions, saveMessage, subscribeMessages } from '../messages'

jest.mock('@/lib/firebase', () => ({ db: {} }))
jest.mock('firebase/firestore', () => ({
  collection: jest.fn(() => 'collection'), doc: jest.fn(() => ({ id: 'new-id' })), deleteField: () => 'DELETE', serverTimestamp: () => 'NOW',
  getDoc: jest.fn(), getDocs: jest.fn(), onSnapshot: jest.fn(() => jest.fn()), orderBy: jest.fn(), query: jest.fn(), setDoc: jest.fn(), updateDoc: jest.fn(), writeBatch: jest.fn(),
}))

const batch = { update: jest.fn(), delete: jest.fn(), commit: jest.fn() }
const friday = { type: 'day', entries: ['Friday'] }
const oldRule = { ref: 'old-rule', data: () => friday }
const saved = (data: object, id = 'a') => ({ id, ref: id, data: () => data, exists: () => true })
beforeEach(() => {
  jest.clearAllMocks()
  jest.mocked(writeBatch).mockReturnValue(batch as never)
  jest.mocked(getDocs).mockResolvedValue({ docs: [oldRule] } as never)
})

it('reads the rules from the message, or from the old place if it has none', async () => {
  expect(await readConditions(saved({ conditions: [] }) as never)).toEqual([])
  expect(getDocs).not.toHaveBeenCalled()
  expect(await readConditions(saved({}) as never)).toEqual([friday])
  // Rules that can't be read must not turn into "always".
  expect(await readConditions(saved({ conditions: 'oops' }) as never)).toEqual(['oops'])
})

it('moves the rules onto the message and clears what no longer applies', async () => {
  await saveMessage('a', { sourceType: 'other', other: { arabicText: '', englishText: 'Hi' }, conditions: [] })
  expect(batch.update.mock.calls[0][1]).toEqual({ sourceType: 'other', other: { arabicText: '', englishText: 'Hi' }, conditions: [], quran: 'DELETE', hadith: 'DELETE', startDate: 'DELETE', endDate: 'DELETE' })
  expect(batch.delete).toHaveBeenCalledWith('old-rule')
  expect(batch.commit).toHaveBeenCalledTimes(1)
})

it('puts a deleted old message back with its rules', async () => {
  jest.mocked(getDoc).mockResolvedValue(saved({ sourceType: 'quran', createdAt: 'then' }) as never)
  const undo = await deleteMessage('a')
  expect(batch.delete).toHaveBeenCalledTimes(2)
  await undo()
  expect(jest.mocked(setDoc).mock.calls[0][1]).toEqual({ sourceType: 'quran', createdAt: 'then', conditions: [friday] })
})

it('reads old rules once, however often the list changes', async () => {
  const onChange = jest.fn()
  subscribeMessages(onChange, jest.fn())
  const listener = jest.mocked(onSnapshot).mock.calls[0][1] as unknown as (snapshot: object) => void
  listener({ docs: [saved({ enabled: true })] })
  await new Promise(resolve => setTimeout(resolve))
  listener({ docs: [saved({ enabled: false })] })
  await new Promise(resolve => setTimeout(resolve))
  expect(getDocs).toHaveBeenCalledTimes(1)
  expect(onChange).toHaveBeenLastCalledWith([{ id: 'a', enabled: false, conditions: [friday] }])
})
