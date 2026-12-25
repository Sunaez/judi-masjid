import React from 'react'
import { act, render, screen } from '@testing-library/react'
import NotFound from '../not-found'
import SiteError from '../(themed)/(site)/error'
import ThemedError from '../(themed)/error'
import AdminError from '../(themed)/admin/error'
import GlobalError from '../global-error'

const error = new Error('secret detail')
beforeEach(() => {
  jest.useFakeTimers()
  jest.spyOn(console, 'error').mockImplementation(() => {}) // also React's <html> inside <div> warning
  window.matchMedia = jest.fn(() => ({ matches: false, addListener: jest.fn(), removeListener: jest.fn() })) as never
  global.fetch = jest.fn().mockRejectedValue(new Error('offline'))
})
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); window.history.replaceState(null, '', '/') })

it('offers a way on from a page that does not exist', () => {
  render(<NotFound />)
  expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Go to the home page' })).toHaveAttribute('href', '/')
  expect(screen.getByRole('link', { name: 'See prayer times' })).toHaveAttribute('href', '/prayer-times')
})

it.each([
  ['site', SiteError, '/'], ['site layout', ThemedError, '/'], ['admin', AdminError, '/admin/dashboard'], ['global', GlobalError, '/'],
])('%s errors offer a retry and a way back without showing the technical detail', (_name, Page, href) => {
  render(<Page error={error} />)
  expect(screen.getByRole('heading', { name: 'Something went wrong' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  expect(screen.getByRole('link')).toHaveAttribute('href', href)
  expect(document.body).not.toHaveTextContent('secret detail')
  act(() => { jest.advanceTimersByTime(120_000) })
  expect(global.fetch).not.toHaveBeenCalled() // only the display restarts itself
})

it('keeps trying to restart the unattended display', async () => {
  window.history.replaceState(null, '', '/display')
  render(<GlobalError error={error} />)
  expect(screen.getByText('The display will restart by itself shortly.')).toBeInTheDocument()
  await act(async () => { await jest.advanceTimersByTimeAsync(60_000) })
  expect(global.fetch).toHaveBeenCalledTimes(2)
})
