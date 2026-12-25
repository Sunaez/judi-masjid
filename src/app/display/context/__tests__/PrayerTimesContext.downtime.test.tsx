// src/app/display/context/__tests__/PrayerTimesContext.downtime.test.tsx
import React from 'react';
import { render, screen, act, waitFor } from '@testing-library/react';
import { PrayerTimesProvider, usePrayerTimesContext } from '../PrayerTimesContext';

// Mock the Firebase hook
const mockTimes = {
  fajrStart: '05:00',
  fajrJamaat: '05:30',
  sunrise: '06:30',
  dhuhrStart: '12:00',
  dhuhrJamaat: '13:00',
  asrStart: '15:00',
  asrJamaat: '16:00',
  maghrib: '18:30',
  ishaStart: '20:00',
  ishaJamaat: '21:00', // 9 PM
};

jest.mock('@/app/hooks/usePrayerTimesFromFirebase', () => ({
  usePrayerTimesFromFirebase: jest.fn(() => ({
    times: mockTimes,
    error: null,
    isLoading: false,
  })),
}));

// Test component
function TestComponent() {
  const { isDowntime, currentMinutes, prayerTimes } = usePrayerTimesContext();
  return (
    <div>
      <div data-testid="is-downtime">{String(isDowntime)}</div>
      <div data-testid="current-minutes">{currentMinutes}</div>
      <div data-testid="isha">{prayerTimes?.ishaJamaat}</div>
      <div data-testid="fajr">{prayerTimes?.fajrJamaat}</div>
    </div>
  );
}

describe('PrayerTimesContext - Downtime Logic', () => {
  const RealDate = global.Date;

  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
    global.Date = RealDate;
  });

  // Helper to mock specific time
  function setMockTime(hours: number, minutes: number) {
    const mockDate = new Date(2024, 0, 15, hours, minutes, 0);
    jest.setSystemTime(mockDate);
  }

  /**
   * Given: Isha jama'at at 21:00, Fajr athan at 05:00
   * Off-peak: 15 minutes after Isha (21:15) to 10 minutes before Fajr athan (04:50)
   */

  describe('downtime calculation', () => {
    it('should NOT be in downtime during daytime (10:00)', () => {
      setMockTime(10, 0); // 10:00 AM

      render(
        <PrayerTimesProvider>
          <TestComponent />
        </PrayerTimesProvider>
      );

      expect(screen.getByTestId('is-downtime').textContent).toBe('false');
    });

    it('should NOT be in downtime just before Isha (20:30)', () => {
      setMockTime(20, 30); // 8:30 PM

      render(
        <PrayerTimesProvider>
          <TestComponent />
        </PrayerTimesProvider>
      );

      expect(screen.getByTestId('is-downtime').textContent).toBe('false');
    });

    it('should NOT be in downtime right after Isha (21:14)', () => {
      setMockTime(21, 14);

      render(
        <PrayerTimesProvider>
          <TestComponent />
        </PrayerTimesProvider>
      );

      expect(screen.getByTestId('is-downtime').textContent).toBe('false');
    });

    it('should BE in downtime 15 minutes after Isha (21:15)', () => {
      setMockTime(21, 15);

      render(
        <PrayerTimesProvider>
          <TestComponent />
        </PrayerTimesProvider>
      );

      expect(screen.getByTestId('is-downtime').textContent).toBe('true');
    });

    it('should BE in downtime at midnight (00:00)', () => {
      setMockTime(0, 0); // Midnight

      render(
        <PrayerTimesProvider>
          <TestComponent />
        </PrayerTimesProvider>
      );

      expect(screen.getByTestId('is-downtime').textContent).toBe('true');
    });

    it('should BE in downtime early morning (03:00)', () => {
      setMockTime(3, 0); // 3:00 AM

      render(
        <PrayerTimesProvider>
          <TestComponent />
        </PrayerTimesProvider>
      );

      expect(screen.getByTestId('is-downtime').textContent).toBe('true');
    });

    it('should BE in downtime just over 10 minutes before Fajr athan (04:49)', () => {
      setMockTime(4, 49);

      render(
        <PrayerTimesProvider>
          <TestComponent />
        </PrayerTimesProvider>
      );

      expect(screen.getByTestId('is-downtime').textContent).toBe('true');
    });

    it('should NOT be in downtime exactly 10 minutes before Fajr athan (04:50)', () => {
      setMockTime(4, 50);

      render(
        <PrayerTimesProvider>
          <TestComponent />
        </PrayerTimesProvider>
      );

      expect(screen.getByTestId('is-downtime').textContent).toBe('false');
    });

    it('should NOT be in downtime just after Fajr (06:00)', () => {
      setMockTime(6, 0); // 6:00 AM

      render(
        <PrayerTimesProvider>
          <TestComponent />
        </PrayerTimesProvider>
      );

      expect(screen.getByTestId('is-downtime').textContent).toBe('false');
    });
  });

  describe('currentMinutes tracking', () => {
    it('should calculate current minutes correctly', () => {
      setMockTime(14, 30); // 2:30 PM = 14*60 + 30 = 870 minutes

      render(
        <PrayerTimesProvider>
          <TestComponent />
        </PrayerTimesProvider>
      );

      expect(screen.getByTestId('current-minutes').textContent).toBe('870');
    });

    it('should handle midnight correctly (0 minutes)', () => {
      setMockTime(0, 0); // Midnight = 0 minutes

      render(
        <PrayerTimesProvider>
          <TestComponent />
        </PrayerTimesProvider>
      );

      expect(screen.getByTestId('current-minutes').textContent).toBe('0');
    });

    it('should handle end of day correctly (23:59 = 1439 minutes)', () => {
      setMockTime(23, 59);

      render(
        <PrayerTimesProvider>
          <TestComponent />
        </PrayerTimesProvider>
      );

      expect(screen.getByTestId('current-minutes').textContent).toBe('1439');
    });
  });
});
