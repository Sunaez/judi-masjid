jest.mock('../../firebase', () => ({
  db: {},
  auth: { authStateReady: jest.fn().mockResolvedValue(undefined), currentUser: { uid: "admin" } },
}));

jest.mock('firebase/firestore', () => ({
  doc: jest.fn(() => ({ path: 'settings/donation' })),
  getDocFromServer: jest.fn(async () => ({ exists: () => true })), // on the admin list
  onSnapshot: jest.fn(),
  serverTimestamp: jest.fn(() => 'server-timestamp'),
  setDoc: jest.fn(),
}));

import { auth } from '../../firebase';
import type { User } from 'firebase/auth';
import { onSnapshot, setDoc } from 'firebase/firestore';
import {
  DEFAULT_DONATION_SETTINGS,
  normalizeDonationSettings,
  saveDonationSettings,
  subscribeDonationSettings,
  validateDonationSettings,
} from '../donationSettings';

const mockedSetDoc = setDoc as jest.MockedFunction<typeof setDoc>;
const mockedOnSnapshot = onSnapshot as unknown as jest.Mock;

describe('donationSettings', () => {
  beforeEach(() => {
    auth.currentUser = { uid: "admin" } as User;
    mockedSetDoc.mockReset();
    mockedOnSnapshot.mockReset();
  });

  it('accepts zero or a positive amount, also once the goal is met or passed', () => {
    expect(validateDonationSettings(500_000, 500_000)).toBeNull();
    expect(validateDonationSettings(600_000, 500_000)).toBeNull();
    expect(validateDonationSettings(0, 500_000)).toBeNull();
    expect(validateDonationSettings(200_000, 500_000)).toBeNull();
    expect(validateDonationSettings(499_999.99, 500_000)).toBeNull();
  });

  it.each([
    [0, 0],
    [-1, 500_000],
    [100, 0],
    [Number.NaN, 500_000],
    [200_000, Number.POSITIVE_INFINITY],
  ])('rejects invalid values: current=%s total=%s', (current, total) => {
    expect(validateDonationSettings(current, total)).not.toBeNull();
  });

  it('falls back to defaults for malformed Firestore data', () => {
    expect(
      normalizeDonationSettings({
        currentAmount: -1,
        totalAmount: 500_000,
      })
    ).toEqual(DEFAULT_DONATION_SETTINGS);
  });

  it('does not write invalid values to Firestore', async () => {
    await expect(
      saveDonationSettings({
        currentAmount: -1,
        totalAmount: 500_000,
      })
    ).rejects.toThrow('cannot be negative');

    expect(mockedSetDoc).not.toHaveBeenCalled();
  });

  it('writes valid values to Firestore', async () => {
    mockedSetDoc.mockResolvedValue();

    await saveDonationSettings({
      currentAmount: 250_000,
      totalAmount: 600_000,
    });

    expect(mockedSetDoc).toHaveBeenCalledWith(
      { path: 'settings/donation' },
      {
        currentAmount: 250_000,
        totalAmount: 600_000,
        updatedAt: 'server-timestamp',
      },
      { merge: true }
    );
  });

  it('rejects signed-out saves before attempting a Firestore write', async () => {
    auth.currentUser = null;
    await expect(saveDonationSettings({ currentAmount: 100, totalAmount: 200 }))
      .rejects.toMatchObject({ code: 'ADMIN_AUTH_REQUIRED' });
    expect(mockedSetDoc).not.toHaveBeenCalled();
  });

  it('waits for the persisted authentication session before saving', async () => {
    auth.currentUser = null;
    (auth.authStateReady as jest.Mock).mockImplementationOnce(async () => {
      auth.currentUser = { uid: 'restored-admin' } as User;
    });
    await saveDonationSettings({ currentAmount: 100, totalAmount: 200 });
    expect(mockedSetDoc).toHaveBeenCalledTimes(1);
  });

  it('streams valid Firestore changes to subscribers', () => {
    const onChange = jest.fn();
    const unsubscribe = jest.fn();

    mockedOnSnapshot.mockImplementation(
      (_reference, handleSnapshot: (snapshot: unknown) => void) => {
        handleSnapshot({
          exists: () => true,
          data: () => ({
            currentAmount: 300_000,
            totalAmount: 750_000,
          }),
        });
        return unsubscribe;
      }
    );

    const returnedUnsubscribe = subscribeDonationSettings(onChange);

    expect(onChange).toHaveBeenCalledWith({
      currentAmount: 300_000,
      totalAmount: 750_000,
      updatedAt: undefined,
    });
    expect(returnedUnsubscribe).toBe(unsubscribe);
  });
});
