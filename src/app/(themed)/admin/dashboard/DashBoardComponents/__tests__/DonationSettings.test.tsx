import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import DonationSettings from '../DonationSettings';
import {
  saveDonationSettings,
  subscribeDonationSettings,
} from '@/lib/firebase/donationSettings';

jest.mock('@/lib/firebase/donationSettings', () => {
  return {
    DEFAULT_DONATION_SETTINGS: {
      currentAmount: 200_000,
      totalAmount: 500_000,
    },
    validateDonationSettings: (currentAmount: number, totalAmount: number) => {
      if (!Number.isFinite(currentAmount) || !Number.isFinite(totalAmount)) {
        return 'Both donation values must be valid numbers.';
      }
      if (currentAmount < 0) {
        return 'The current donation amount cannot be negative.';
      }
      if (currentAmount === 0 && totalAmount === 0) {
        return 'The current amount and target cannot both be zero.';
      }
      if (totalAmount <= 0) {
        return 'The donation target must be greater than zero.';
      }
      return null;
    },
    subscribeDonationSettings: jest.fn(),
    saveDonationSettings: jest.fn(),
  };
});

const mockedSubscribe = subscribeDonationSettings as jest.MockedFunction<
  typeof subscribeDonationSettings
>;
const mockedSave = saveDonationSettings as jest.MockedFunction<
  typeof saveDonationSettings
>;

describe('DonationSettings admin panel', () => {
  beforeEach(() => {
    mockedSave.mockReset();
    mockedSubscribe.mockImplementation((onChange) => {
      onChange({ currentAmount: 200_000, totalAmount: 500_000 });
      return jest.fn();
    });
  });

  it('never offers the defaults for saving when the real amounts could not be loaded', () => {
    mockedSubscribe.mockImplementation((_onChange, fail) => {
      fail?.(new Error('offline') as never);
      return jest.fn();
    });
    const onError = jest.fn();
    const { unmount } = render(<DonationSettings onSuccess={jest.fn()} onError={onError} />);
    expect(onError).toHaveBeenCalled();
    expect(screen.queryByLabelText('Current donation amount')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save Donation Settings' })).toBeDisabled();
    unmount();
  });

  it('records a goal that has been met', async () => {
    mockedSave.mockResolvedValue();
    render(
      <DonationSettings onSuccess={jest.fn()} onError={jest.fn()} />
    );

    fireEvent.change(screen.getByLabelText('Current donation amount'), {
      target: { value: '500000' },
    });

    expect(screen.getByText('Goal reached')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save Donation Settings' }));
    await waitFor(() => expect(mockedSave).toHaveBeenCalledWith({ currentAmount: 500_000, totalAmount: 500_000 }));
  });

  it('blocks saving when both values are zero', () => {
    render(
      <DonationSettings onSuccess={jest.fn()} onError={jest.fn()} />
    );

    fireEvent.change(screen.getByLabelText('Current donation amount'), {
      target: { value: '0' },
    });
    fireEvent.change(screen.getByLabelText('Total fundraising target'), {
      target: { value: '0' },
    });

    expect(
      screen.getByText('The current amount and target cannot both be zero.')
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Save Donation Settings' })
    ).toBeDisabled();
  });

  it('saves valid values', async () => {
    const onSuccess = jest.fn();
    mockedSave.mockResolvedValue();

    render(
      <DonationSettings onSuccess={onSuccess} onError={jest.fn()} />
    );

    fireEvent.change(screen.getByLabelText('Current donation amount'), {
      target: { value: '250000' },
    });
    fireEvent.change(screen.getByLabelText('Total fundraising target'), {
      target: { value: '600000' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'Save Donation Settings' })
    );

    await waitFor(() => {
      expect(mockedSave).toHaveBeenCalledWith({
        currentAmount: 250_000,
        totalAmount: 600_000,
      });
    });
    expect(onSuccess).toHaveBeenCalledWith('Donation settings saved');
  });
});
