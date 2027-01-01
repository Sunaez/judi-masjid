import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { DEFAULT_SLIDES } from '@/lib/displaySlides'
import { saveDisplaySlides, subscribeDisplaySlides } from '@/lib/firebase/displaySlides'
import DisplaySlidesSettings from '../DisplaySlidesSettings'

jest.mock('@/lib/firebase/displaySlides', () => ({ subscribeDisplaySlides: jest.fn(), saveDisplaySlides: jest.fn() }))

const names = () => screen.getAllByRole('listitem').map(item => within(item).getByText(/./, { selector: 'strong' }).textContent)
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const show = () => {
  const handlers = { onSuccess: jest.fn(), onError: jest.fn() }
  render(<DisplaySlidesSettings {...handlers} />)
  return handlers
}

beforeEach(() => {
  jest.mocked(saveDisplaySlides).mockReset().mockResolvedValue()
  jest.mocked(subscribeDisplaySlides).mockReset().mockImplementation(onChange => { onChange(DEFAULT_SLIDES); return jest.fn() })
})

it('switches off feedback and adds another messages slide', async () => {
  const { onSuccess } = show()
  expect(screen.getByRole('button', { name: 'Save slides' })).toBeDisabled()
  fireEvent.click(screen.getByRole('switch', { name: 'Show Feedback' }))
  press('Add')
  press('Move Messages 2 up')
  expect(names().slice(-2)).toEqual(['Messages 2', 'Feedback'])
  press('Save slides')
  await waitFor(() => expect(onSuccess).toHaveBeenCalled())
  const saved = jest.mocked(saveDisplaySlides).mock.calls[0][0].map(({ key, enabled }) => ({ key, enabled }))
  expect(saved.slice(-2)).toEqual([{ key: 'message', enabled: true }, { key: 'feedback', enabled: false }])
  expect(saved).toHaveLength(DEFAULT_SLIDES.length + 1)
})

it('removes only extra copies, and can undo', () => {
  show()
  expect(screen.queryByRole('button', { name: /^Remove/ })).not.toBeInTheDocument()
  press('Add')
  press('Remove Messages 1')
  expect(screen.queryByRole('button', { name: /^Remove/ })).not.toBeInTheDocument()
  expect(names().at(-1)).toBe('Messages')
  press('Undo changes')
  expect(names().at(-1)).toBe('Feedback')
})

it('keeps at least one slide on', () => {
  show()
  screen.getAllByRole('switch').forEach(toggle => fireEvent.click(toggle))
  expect(screen.getByRole('alert')).toHaveTextContent('Keep at least one slide on.')
  expect(screen.getByRole('button', { name: 'Save slides' })).toBeDisabled()
})

it('offers nothing to save until the saved slides are known', () => {
  jest.mocked(subscribeDisplaySlides).mockImplementation((_onChange, fail) => { fail?.(new Error('offline') as never); return jest.fn() })
  const { onError } = show()
  expect(onError).toHaveBeenCalled()
  expect(screen.queryByRole('button', { name: 'Save slides' })).not.toBeInTheDocument()
})
