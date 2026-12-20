import React from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import JumuahSettings from '../JumuahSettings'
import { saveJumuahTimes } from '@/lib/firebase/jumuahSettings'

jest.mock('@/lib/firebase/jumuahSettings', () => ({
  subscribeJumuahTimes: jest.fn(callback => { callback({ winter: '12:45', summer: '13:30' }); return jest.fn() }),
  saveJumuahTimes: jest.fn().mockResolvedValue(undefined),
}))

describe('JumuahSettings', () => {
  beforeEach(() => {
    jest.useFakeTimers()
    jest.setSystemTime(new Date('2026-12-20T12:00:00Z'))
  })
  afterEach(() => jest.useRealTimers())

  it('shows the stored times and which applies this coming Friday', () => {
    render(<JumuahSettings onSuccess={jest.fn()} onError={jest.fn()} />)
    expect(screen.getByLabelText(/Winter \(GMT\)/)).toHaveValue('12:45')
    expect(screen.getByLabelText(/Summer \(BST\)/)).toHaveValue('13:30')
    expect(screen.getByText('This coming Friday').nextSibling).toHaveTextContent('12:45')
  })

  it('saves both times', async () => {
    const onSuccess = jest.fn()
    render(<JumuahSettings onSuccess={onSuccess} onError={jest.fn()} />)
    fireEvent.change(screen.getByLabelText(/Winter \(GMT\)/), { target: { value: '13:00' } })
    fireEvent.click(screen.getByRole('button', { name: /Save Jumu'ah Times/ }))
    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith("Jumu'ah times saved"))
    expect(saveJumuahTimes).toHaveBeenCalledWith({ winter: '13:00', summer: '13:30' })
  })

  it('blocks saving an empty time', () => {
    render(<JumuahSettings onSuccess={jest.fn()} onError={jest.fn()} />)
    fireEvent.change(screen.getByLabelText(/Summer \(BST\)/), { target: { value: '' } })
    expect(screen.getByRole('alert')).toHaveTextContent(/summer/i)
    expect(screen.getByRole('button', { name: /Save Jumu'ah Times/ })).toBeDisabled()
  })
})
