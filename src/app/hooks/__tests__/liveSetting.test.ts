import { act, renderHook } from '@testing-library/react'
import { createLiveSetting } from '../liveSetting'

type Value = { winter: string }
const KEY = 'test.setting'
const normalize = (data: unknown) => ({ winter: (data as Value).winter })

function setup() {
  let send!: (value: Value) => void
  let fail!: (error: Error) => void
  const subscribe = jest.fn((next, onError) => { send = next; fail = onError; return jest.fn() })
  const useSetting = createLiveSetting<Value>({ storageKey: KEY, fallback: { winter: '12:45' }, normalize, load: async () => subscribe })
  return { useSetting, subscribe, send: (value: Value) => act(() => send(value)), fail: () => act(() => fail(new Error('offline'))) }
}

beforeEach(() => { jest.useFakeTimers(); window.localStorage.clear(); jest.spyOn(console, 'warn').mockImplementation(() => {}) })
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks() })

it('starts from the saved copy, follows changes, and shares one listener', async () => {
  window.localStorage.setItem(KEY, JSON.stringify({ winter: '13:00' }))
  const { useSetting, subscribe, send } = setup()
  const first = renderHook(useSetting)
  renderHook(useSetting)
  await act(async () => {})
  expect(subscribe).toHaveBeenCalledTimes(1)
  const before = first.result.current
  expect(before).toEqual({ winter: '13:00' })

  send({ winter: '13:00' })
  expect(first.result.current).toBe(before)
  send({ winter: '13:10' })
  expect(first.result.current).toEqual({ winter: '13:10' })
  expect(JSON.parse(window.localStorage.getItem(KEY)!)).toEqual({ winter: '13:10' })
})

it('keeps the last value and listens again after the connection fails', async () => {
  const { useSetting, subscribe, send, fail } = setup()
  const { result } = renderHook(useSetting)
  await act(async () => {})
  send({ winter: '13:10' })
  fail()
  expect(result.current).toEqual({ winter: '13:10' })
  act(() => { jest.advanceTimersByTime(5_000) })
  expect(subscribe).toHaveBeenCalledTimes(2)
  send({ winter: '13:20' })
  expect(result.current).toEqual({ winter: '13:20' })
})
