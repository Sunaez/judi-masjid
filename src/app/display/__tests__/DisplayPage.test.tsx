// src/app/display/__tests__/DisplayPage.test.tsx
import React from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';

// Mock all complex components
jest.mock('../Components/Rotator', () => ({
  __esModule: true,
  default: () => <div data-testid="rotator">Rotator Component</div>,
}));

jest.mock('../Components/PrayerTimeline', () => ({
  __esModule: true,
  default: ({ asTable }: { asTable: boolean }) => <div data-testid="prayer-timeline" data-table={asTable}>Prayer Timeline Component</div>,
}));

jest.mock('../Components/AthanOverlay', () => ({ __esModule: true, default: () => <div data-testid="athan-overlay" /> }));
jest.mock('../Components/PrayerOverlay', () => ({
  __esModule: true,
  default: () => <div data-testid="prayer-overlay">Prayer Overlay Component</div>,
}));

jest.mock('../Components/PostPrayerTableOverlay', () => ({
  __esModule: true,
  default: () => <div data-testid="post-prayer-overlay">Post Prayer Table Overlay</div>,
}));

jest.mock('../Components/DowntimeDisplay', () => ({
  __esModule: true,
  default: () => <div data-testid="downtime-display">Downtime Display Component</div>,
}));

jest.mock('../Components/SlideshowOverlay', () => ({
  __esModule: true,
  default: () => <div data-testid="slideshow-overlay">SlideShow Overlay</div>,
}));

// Variable to control mock behavior
let mockIsDowntime = false;
let mockIsLoading = false;
let mockSlideshowActive = false;

jest.mock('@/lib/firebase/slideshowSettings', () => ({
  subscribeSlideshowSettings: jest.fn((onChange) => {
    onChange({
      active: mockSlideshowActive,
      startTime: mockSlideshowActive ? '12:00' : null,
      endTime: mockSlideshowActive ? '13:00' : null,
    });
    return jest.fn();
  }),
  isSlideshowWindowActive: jest.fn(() => mockSlideshowActive),
}));

jest.mock('../context/PrayerTimesContext', () => ({
  usePrayerTimesContext: () => ({
    prayerTimes: {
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
    },
    isLoading: mockIsLoading,
    error: null,
    currentMinutes: 720,
    isDowntime: mockIsDowntime,
    isRamadan: false,
    isRamadanPeriod: false,
    isFirstTenRamadanDays: false,
    isLastTenRamadanDays: false,
  }),
}));

jest.mock('../context/DebugContext', () => ({
  useDebugContext: () => ({
    downtimeOverride: false,
    downtimeOverrideActive: false,
    toggleDowntimeOverride: jest.fn(),
    rotatorAdvanceSignal: 0,
    advanceRotator: jest.fn(),
    prayerOverlayTestSignal: 0,
    testPrayerOverlay: jest.fn(),
    postPrayerTableTestSignal: 0,
    testPostPrayerTable: jest.fn(),
    ramadanPreviewActive: false,
    toggleRamadanPreview: jest.fn(),
    donationGoalPreviewSignal: 0,
    previewDonationGoal: jest.fn(),
    notification: '',
  }),
}));

// Import after mocking
import Display from '../page';

describe('Display Page', () => {
  beforeEach(() => {
    mockIsDowntime = false;
    mockIsLoading = false;
    mockSlideshowActive = false;
  });

  describe('Normal Mode', () => {
    it('should render Rotator in normal mode', async () => {
      mockIsDowntime = false;
      render(<Display />);
      expect(await screen.findByTestId('rotator')).toBeInTheDocument();
    });

    it('should render PrayerTimeline in normal mode', async () => {
      mockIsDowntime = false;
      render(<Display />);
      expect(await screen.findByTestId('prayer-timeline')).toBeInTheDocument();
    });

    it('should render PrayerOverlay in normal mode', async () => {
      mockIsDowntime = false;
      render(<Display />);
      expect(await screen.findByTestId('prayer-overlay')).toBeInTheDocument();
    });

    it('should render PostPrayerTableOverlay in normal mode', async () => {
      mockIsDowntime = false;
      render(<Display />);
      expect(await screen.findByTestId('post-prayer-overlay')).toBeInTheDocument();
    });

    it('should NOT render DowntimeDisplay in normal mode', async () => {
      mockIsDowntime = false;
      render(<Display />);
      await screen.findByTestId('rotator');
      expect(screen.queryByTestId('downtime-display')).not.toBeInTheDocument();
    });
  });

  it('switches to the tall layout when the screen is turned on its side, and back', () => {
    const turn = (width: number, height: number) => act(() => {
      Object.assign(window, { innerWidth: width, innerHeight: height });
      window.dispatchEvent(new Event('resize'));
    });
    const stage = () => document.querySelector('.display-stage');
    render(<Display />);

    turn(1080, 1920);
    expect(stage()).toHaveAttribute('data-layout', 'portrait');
    expect(stage()).toHaveStyle({ width: '1080px', height: '1920px', transform: 'scale(1)' });
    expect(screen.getByTestId('prayer-timeline')).toHaveAttribute('data-table', 'true');
    expect(screen.getByRole('banner')).toHaveTextContent('Al-Judi Masjid');

    turn(1920, 1080);
    expect(stage()).toHaveAttribute('data-layout', 'landscape');
    expect(screen.getByTestId('prayer-timeline')).toHaveAttribute('data-table', 'false');
    expect(screen.queryByRole('banner')).not.toBeInTheDocument();
  });

  describe('Downtime Mode', () => {
    it("still renders the athan overlay, for an early Fajr", async () => {
      mockIsDowntime = true;
      render(<Display />);
      expect(await screen.findByTestId('athan-overlay')).toBeInTheDocument();
    });

    it('should render DowntimeDisplay in downtime mode', async () => {
      mockIsDowntime = true;
      render(<Display />);
      expect(await screen.findByTestId('downtime-display')).toBeInTheDocument();
    });

    it('should NOT render Rotator in downtime mode', async () => {
      mockIsDowntime = true;
      render(<Display />);
      await screen.findByTestId('downtime-display');
      expect(screen.queryByTestId('rotator')).not.toBeInTheDocument();
    });

    it('should NOT render PrayerTimeline in downtime mode', async () => {
      mockIsDowntime = true;
      render(<Display />);
      await screen.findByTestId('downtime-display');
      expect(screen.queryByTestId('prayer-timeline')).not.toBeInTheDocument();
    });

    it('should NOT render PrayerOverlay in downtime mode', async () => {
      mockIsDowntime = true;
      render(<Display />);
      await screen.findByTestId('downtime-display');
      expect(screen.queryByTestId('prayer-overlay')).not.toBeInTheDocument();
    });

    it('should NOT render PostPrayerTableOverlay in downtime mode', async () => {
      mockIsDowntime = true;
      render(<Display />);
      await screen.findByTestId('downtime-display');
      expect(screen.queryByTestId('post-prayer-overlay')).not.toBeInTheDocument();
    });
  });

  describe('SlideShow Mode', () => {
    it('should render only the slideshow overlay when schedule is active', async () => {
      mockSlideshowActive = true;
      render(<Display />);

      expect(await screen.findByTestId('slideshow-overlay')).toBeInTheDocument();
      expect(screen.queryByTestId('rotator')).not.toBeInTheDocument();
      expect(screen.queryByTestId('prayer-timeline')).not.toBeInTheDocument();
      expect(screen.queryByTestId('downtime-display')).not.toBeInTheDocument();

      await waitFor(() => {
        expect(screen.queryByText('Loading...')).not.toBeInTheDocument();
      });
    });
  });

  describe('Loading State', () => {
    it('should show loading state when isLoading is true', () => {
      mockIsLoading = true;
      render(<Display />);
      expect(screen.getByText('Loading...')).toBeInTheDocument();
    });

    it('should NOT render Rotator when loading', () => {
      mockIsLoading = true;
      render(<Display />);
      expect(screen.queryByTestId('rotator')).not.toBeInTheDocument();
    });

    it('should NOT render DowntimeDisplay when loading', () => {
      mockIsLoading = true;
      render(<Display />);
      expect(screen.queryByTestId('downtime-display')).not.toBeInTheDocument();
    });
  });
});
