import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import DonationOptions from '../DonationOptions'

describe('DonationOptions donate button', () => {
  const fetchMock = jest.fn()

  beforeEach(() => {
    fetchMock.mockReset()
    global.fetch = fetchMock as unknown as typeof fetch
  })

  it('stays enabled and explains itself when no amount is entered', async () => {
    const user = userEvent.setup()
    render(<DonationOptions />)

    const button = screen.getByRole('button', { name: /donate securely with stripe/i })
    expect(button).toBeEnabled()

    await user.click(button)

    expect(screen.getByRole('alert')).toHaveTextContent(/enter an amount/i)
    expect(screen.getByLabelText(/donation amount/i)).toHaveFocus()
    expect(screen.getByLabelText(/donation amount/i)).toHaveAttribute('aria-invalid', 'true')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('can be pressed again after coming back from Stripe to the page as it was left', async () => {
    const user = userEvent.setup()
    fetchMock.mockReturnValue(new Promise(() => {}))
    render(<DonationOptions />)
    await user.type(screen.getByLabelText(/donation amount/i), '10')
    await user.click(screen.getByRole('button', { name: /donate securely with stripe/i }))
    expect(screen.getByRole('button', { name: /opening stripe checkout/i })).toBeDisabled()

    fireEvent(window, Object.assign(new Event('pageshow'), { persisted: true }))
    expect(screen.getByRole('button', { name: /donate securely with stripe/i })).toBeEnabled()
  })

  it('clears the message once an amount is typed and starts checkout', async () => {
    const user = userEvent.setup()
    fetchMock.mockResolvedValue({ ok: false, json: async () => ({ error: 'Stripe is not configured.' }) })
    render(<DonationOptions />)

    await user.click(screen.getByRole('button', { name: /donate securely with stripe/i }))
    await user.type(screen.getByLabelText(/donation amount/i), '10')
    expect(screen.queryByText(/enter an amount/i)).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /donate securely with stripe/i }))
    expect(fetchMock).toHaveBeenCalledWith('/api/stripe/checkout-session', expect.objectContaining({ method: 'POST' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Stripe is not configured.')
  })
})
