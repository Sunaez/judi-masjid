// src/app/display/Components/__tests__/DowntimeDisplay.test.tsx
import React from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';

// Mock Firebase
jest.mock('@/lib/firebase', () => ({
  db: {},
}));

jest.mock('firebase/firestore', () => ({
  doc: jest.fn(),
  getDoc: jest.fn(() => Promise.resolve({
    exists: () => false,
    data: () => ({}),
  })),
}));

// Mock getPrayerTimesByDate to return null (fallback to Next Fajr)
jest.mock('@/lib/firebase/prayerTimes', () => {
  const actual = jest.requireActual('@/lib/firebase/prayerTimes');

  return {
    ...actual,
    getPrayerTimesByDate: jest.fn(() => Promise.resolve(null)),
  };
});

// Mock prayer times context
const mockPrayerTimes = {
  fajrStart: '05:00',
  fajrJamaat: '05:30',
  sunrise: '06:30',
  dhuhrStart: '12:00',
  dhuhrJamaat: '13:00',
  asrStart: '15:00',
  asrJamaat: '16:00',
  maghrib: '18:30',
  ishaStart: '20:00',
  ishaJamaat: '21:00',
};

jest.mock('../../context/PrayerTimesContext', () => ({
  usePrayerTimesContext: () => ({
    prayerTimes: mockPrayerTimes,
    isLoading: false,
    error: null,
    currentMinutes: 1380, // 23:00
    isDowntime: true,
    isRamadan: false,
  }),
}));

jest.mock('@/app/hooks/useJumuahTimes', () => ({ useJumuahTimes: () => ({ winter: '12:45', summer: '13:30' }) }));

// Import after mocking
import DowntimeDisplay from '../DowntimeDisplay';
import { getPrayerTimesByDate } from '@/lib/firebase/prayerTimes';

const mockGetPrayerTimesByDate = getPrayerTimesByDate as jest.MockedFunction<
  typeof getPrayerTimesByDate
>;
const originalFetch = global.fetch;

beforeEach(() => {
  mockGetPrayerTimesByDate.mockClear();
  mockGetPrayerTimesByDate.mockImplementation(() => new Promise(() => {}));
  global.fetch = jest.fn(() => new Promise<Response>(() => {}));
});

afterAll(() => {
  global.fetch = originalFetch;
});

describe('DowntimeDisplay', () => {
  const RealDate = global.Date;

  beforeEach(() => {
    jest.useFakeTimers();
    const mockDate = new Date(2024, 0, 15, 23, 30, 45);
    jest.setSystemTime(mockDate);
  });

  afterEach(() => {
    jest.useRealTimers();
    global.Date = RealDate;
  });

  it('should render without crashing', () => {
    render(<DowntimeDisplay />);
    expect(screen.getByText('Off-Peak Mode')).toBeInTheDocument();
  });

  it('should display the current time', () => {
    render(<DowntimeDisplay />);
    // The time should be displayed (23:30)
    expect(screen.getByText('23:30')).toBeInTheDocument();
  });

  it('should not display seconds', () => {
    const { container } = render(<DowntimeDisplay />);
    expect(container).not.toHaveTextContent(':45');
  });

  it('should display the date', () => {
    render(<DowntimeDisplay />);
    // Should show the Gregorian date
    expect(screen.getByText(/Monday/i)).toBeInTheDocument();
    expect(screen.getByText(/January/i)).toBeInTheDocument();
    expect(screen.getByText(/2024/i)).toBeInTheDocument();
  });

  it('shows the same Islamic date as the rest of the display, on the first day of Ramadan', () => {
    jest.setSystemTime(new Date('2027-02-08T20:30:00Z'));
    render(<DowntimeDisplay />);
    expect(screen.getByText('Ramadan 1, 1448 AH')).toBeInTheDocument();
    expect(screen.getByText(/^Monday,? 8 February 2027$/)).toBeInTheDocument();
  });

  it('should show loading instead of using today’s Fajr for tomorrow', () => {
    render(<DowntimeDisplay />);
    expect(screen.getByText('Loading prayer times...')).toBeInTheDocument();
    expect(screen.queryByText('Next Fajr')).not.toBeInTheDocument();
    expect(screen.queryByText('05:30')).not.toBeInTheDocument();
  });

  it('should show Tomorrow\'s Prayer Times before midnight', () => {
    // Time is 23:30 (before midnight)
    render(<DowntimeDisplay />);
    expect(screen.getByText("Tomorrow's Prayer Times")).toBeInTheDocument();
  });

  it('should fetch tomorrow\'s prayer times before midnight', async () => {
    render(<DowntimeDisplay />);

    await waitFor(() => {
      expect(mockGetPrayerTimesByDate).toHaveBeenCalledWith('16/01/2024');
    });
  });

  it('should have proper background styling with CSS variables', () => {
    const { container } = render(<DowntimeDisplay />);
    const mainDiv = container.firstChild as HTMLElement;
    // Now uses CSS variables instead of hardcoded colors
    expect(mainDiv.style.backgroundImage).toContain('linear-gradient');
    expect(mainDiv.style.backgroundImage).toContain('var(--background-start)');
    expect(mainDiv.style.color).toBe('var(--text-color)');
  });

  it('should have two-column layout', () => {
    const { container } = render(<DowntimeDisplay />);
    // Check for grid with 2 columns
    const gridElement = container.querySelector('.grid-cols-2');
    expect(gridElement).toBeTruthy();
  });
});

describe('DowntimeDisplay - After Midnight', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    // Set time to 02:30 (after midnight)
    const mockDate = new Date(2024, 0, 16, 2, 30, 0);
    jest.setSystemTime(mockDate);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('should show Today\'s Prayer Times after midnight', () => {
    render(<DowntimeDisplay />);
    expect(screen.getByText("Today's Prayer Times")).toBeInTheDocument();
  });

  it('should fetch today\'s prayer times after midnight', async () => {
    render(<DowntimeDisplay />);

    await waitFor(() => {
      expect(mockGetPrayerTimesByDate).toHaveBeenCalledWith('16/01/2024');
    });

    expect(mockGetPrayerTimesByDate).not.toHaveBeenCalledWith('17/01/2024');
  });
});

describe('DowntimeDisplay - Time Updates', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('should update the clock across a minute boundary', async () => {
    const mockDate = new Date(2024, 0, 15, 23, 30, 0);
    jest.setSystemTime(mockDate);

    mockGetPrayerTimesByDate.mockResolvedValue(mockPrayerTimes);
    await act(async () => { render(<DowntimeDisplay />); });
    expect(screen.getByText('23:30')).toBeInTheDocument();
    await act(async () => {
      jest.advanceTimersByTime(60_000);
    });
    expect(screen.getByText('23:31')).toBeInTheDocument();
  });
});

describe('DowntimeDisplay - Start and jama\'at times', () => {
  beforeEach(() => { jest.useFakeTimers(); });
  afterEach(() => { jest.useRealTimers(); });

  /** Each row as [name, ...cells]; a merged cell is written "time (merged)". */
  async function rowsAt(now: string, times: Partial<Record<keyof typeof mockPrayerTimes, string | null>> = {}) {
    jest.setSystemTime(new Date(now));
    localStorage.clear();
    mockGetPrayerTimesByDate.mockResolvedValue({ ...mockPrayerTimes, ...times } as never);
    await act(async () => { render(<DowntimeDisplay />); });
    return [...document.querySelectorAll('tbody tr')].map(row => [...row.children].map(cell =>
      cell.textContent + (cell.getAttribute('colspan') === '2' ? ' (merged)' : '')));
  }

  it('shows both times, with Maghrib merged', async () => {
    expect(await rowsAt('2024-01-15T23:00:00Z')).toEqual([
      ['Fajr', '05:00', '05:30'],
      ['Dhuhr', '12:00', '13:00'],
      ['Asr', '15:00', '16:00'],
      ['Maghrib', '18:30 (merged)'],
      ['Isha', '20:00', '21:00'],
    ]);
  });

  it('merges a prayer with no jama\'at, or with jama\'at at the start', async () => {
    const rows = await rowsAt('2024-01-15T23:00:00Z', { asrJamaat: null, fajrStart: '5:30', ishaStart: null, ishaJamaat: null });
    expect(rows[0]).toEqual(['Fajr', '5:30 (merged)']);
    expect(rows[2]).toEqual(['Asr', '15:00 (merged)']);
    expect(rows[4]).toEqual(['Isha', '— (merged)']);
  });

  it('keeps the jama\'at when only the start is missing', async () => {
    expect((await rowsAt('2024-01-15T23:00:00Z', { asrStart: null }))[2]).toEqual(['Asr', '—', '16:00']);
  });

  it.each([
    ['Wednesday night', '2024-01-17T23:00:00Z', ['Dhuhr', '12:00', '13:00']],
    ['Thursday night', '2024-01-18T23:00:00Z', ["Jumu'ah", '12:00', '12:45']],
    ['Thursday night in summer', '2024-07-18T22:00:00Z', ["Jumu'ah", '12:00', '13:30']],
    ['Thursday night after midnight', '2024-01-19T03:00:00Z', ["Jumu'ah", '12:00', '12:45']],
    ['Friday night', '2024-01-19T23:00:00Z', ['Dhuhr', '12:00', '13:00']],
  ])('%s', async (_night, now, row) => {
    expect((await rowsAt(now))[1]).toEqual(row);
  });
});
