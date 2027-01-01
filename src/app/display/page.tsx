// src/app/display/page.tsx
'use client';

import React, { useEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import Rotator from './Components/Rotator';
import PrayerTimeline from './Components/PrayerTimeline';
import PrayerOverlay from './Components/PrayerOverlay';
import AthanOverlay from './Components/AthanOverlay';
import PostPrayerTableOverlay from './Components/PostPrayerTableOverlay';
import DowntimeDisplay from './Components/DowntimeDisplay';
import SlideshowOverlay from './Components/SlideshowOverlay';
import IslamicBackdrop from './Components/IslamicBackdrop';
import PortraitHeader from './Components/PortraitHeader';
import DisplayBoundary from './Components/DisplayBoundary';
import { usePrayerTimesContext } from './context/PrayerTimesContext';
import { useDebugContext } from './context/DebugContext';
import { useSlideshowSettings } from '@/app/hooks/useSlideshowSettings';
import { isSlideshowWindowActive } from '@/lib/firebase/slideshowSettings';

// Transition duration in seconds
const TRANSITION_DURATION = 1.2;
/**
 * The display is drawn on a stage of a fixed size, which is then scaled to fit the screen. A screen
 * turned on its side gets a taller stage: a clock and today's table, with the slides in between.
 */
const LANDSCAPE = { width: 1920, height: 1080, rotatorHeight: 702, timelineHeight: 378 };
const PORTRAIT = { width: 1080, height: 1920, rotatorHeight: 720, timelineHeight: 960 };
/** Slides are made for a wide screen, so in portrait they are drawn larger and shrunk to fit. */
const PORTRAIT_SLIDE_SCALE = 0.72;

function DisplayContent() {
  const { isLoading, isConnectionFailed, isDowntime: contextDowntime } = usePrayerTimesContext();
  const { downtimeOverride, downtimeOverrideActive } = useDebugContext();
  const slideshowSettings = useSlideshowSettings();
  const [slideshowNow, setSlideshowNow] = useState(() => new Date());
  const [viewport, setViewport] = useState(() => ({
    width: LANDSCAPE.width,
    height: LANDSCAPE.height,
  }));

  // Use automatic time-based detection, but allow debug override when active
  const isDowntime = downtimeOverrideActive ? downtimeOverride : contextDowntime;
  const isSlideshowActive = isSlideshowWindowActive(
    slideshowSettings,
    slideshowNow
  );

  // Track which mode is currently displayed (allows for smooth transition)
  const [displayMode, setDisplayMode] = useState<'normal' | 'downtime' | null>(null);

  // Refs for transition animations
  const containerRef = useRef<HTMLDivElement>(null);
  const normalRef = useRef<HTMLDivElement>(null);
  const downtimeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setSlideshowNow(new Date());
    }, 1000);

    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    const updateViewport = () => {
      setViewport({
        width: window.innerWidth,
        height: window.innerHeight,
      });
    };

    updateViewport();
    window.addEventListener('resize', updateViewport);

    return () => window.removeEventListener('resize', updateViewport);
  }, []);

  // Initialize display mode once loading is complete
  useEffect(() => {
    if (!isLoading && displayMode === null) {
      setDisplayMode(isDowntime ? 'downtime' : 'normal');
    }
  }, [isLoading, isDowntime, displayMode]);

  // Handle transitions between modes
  useEffect(() => {
    if (isLoading || displayMode === null) return;

    const targetMode = isDowntime ? 'downtime' : 'normal';

    // If already in the target mode, no transition needed
    if (targetMode === displayMode) return;

    // The target is rendered in this commit, so both refs exist before animation.
    if (isSlideshowActive) {
      setDisplayMode(targetMode);
      return;
    }

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        onComplete: () => {
          // Restore GSAP's temporary styles before React commits final visibility.
          // Reverting during the subsequent effect cleanup would hide the new screen.
          ctx.revert();
          setDisplayMode(targetMode);
        },
      });

      // Fade out current mode with a slight scale and blur effect
      if (displayMode === 'normal' && normalRef.current) {
        tl.to(normalRef.current, {
          autoAlpha: 0,
          scale: 0.98,
          filter: 'blur(10px)',
          duration: TRANSITION_DURATION / 2,
          ease: 'power2.in',
        });
      } else if (displayMode === 'downtime' && downtimeRef.current) {
        tl.to(downtimeRef.current, {
          autoAlpha: 0,
          scale: 0.98,
          filter: 'blur(10px)',
          duration: TRANSITION_DURATION / 2,
          ease: 'power2.in',
        });
      }

      // Brief pause at the crossover
      tl.to({}, { duration: 0.1 });

      // Fade in new mode
      if (targetMode === 'downtime' && downtimeRef.current) {
        tl.fromTo(
          downtimeRef.current,
          {
            autoAlpha: 0,
            scale: 1.02,
            filter: 'blur(10px)',
          },
          {
            autoAlpha: 1,
            scale: 1,
            filter: 'blur(0px)',
            duration: TRANSITION_DURATION / 2,
            ease: 'power2.out',
          }
        );
      } else if (targetMode === 'normal' && normalRef.current) {
        tl.fromTo(
          normalRef.current,
          {
            autoAlpha: 0,
            scale: 1.02,
            filter: 'blur(10px)',
          },
          {
            autoAlpha: 1,
            scale: 1,
            filter: 'blur(0px)',
            duration: TRANSITION_DURATION / 2,
            ease: 'power2.out',
          }
        );
      }
    }, containerRef);

    return () => ctx.revert();
  }, [isDowntime, isLoading, displayMode, isSlideshowActive]);

  if (isSlideshowActive) {
    return <SlideshowOverlay />;
  }

  // Show loading state briefly
  if (isLoading) {
    return (
      <div
        className="flex h-full w-full items-center justify-center"
        style={{
          color: 'var(--text-color)',
        }}
      >
        <div className="text-2xl opacity-50">Loading...</div>
      </div>
    );
  }

  const isPortrait = viewport.height > viewport.width;
  const stage = isPortrait ? PORTRAIT : LANDSCAPE;
  const scale = Math.min(
    viewport.width / stage.width,
    viewport.height / stage.height
  );
  const stageWidth = stage.width * scale;
  const stageHeight = stage.height * scale;

  // Determine what to render based on current display mode and transition state
  const showNormal = displayMode === 'normal' || !isDowntime;
  const showDowntime = displayMode === 'downtime' || isDowntime;

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div
        ref={containerRef}
        className="absolute left-1/2 top-1/2 overflow-hidden"
        style={{
          width: stageWidth,
          height: stageHeight,
          transform: 'translate(-50%, -50%)',
        }}
      >
        <div
          className="display-stage origin-top-left"
          data-layout={isPortrait ? 'portrait' : 'landscape'}
          style={{
            width: stage.width,
            height: stage.height,
            transform: `scale(${scale})`,
          }}
        >
          {/* Normal mode display */}
          {showNormal && (
            <div
              ref={normalRef}
              id="app"
              className="display-screen-normal absolute inset-0 flex h-full w-full flex-col overflow-hidden"
              style={{
                visibility: displayMode === 'normal' ? 'visible' : 'hidden',
              }}
            >
              <IslamicBackdrop />
              {isPortrait && <PortraitHeader />}
              <div
                className="display-rotator-section relative w-full flex-none overflow-hidden"
                style={{
                  height: stage.rotatorHeight,
                  background: 'var(--display-rotator-surface)',
                }}
              >
                <div
                  className="h-full w-full origin-top-left"
                  style={isPortrait ? {
                    width: stage.width / PORTRAIT_SLIDE_SCALE,
                    height: stage.rotatorHeight / PORTRAIT_SLIDE_SCALE,
                    transform: `scale(${PORTRAIT_SLIDE_SCALE})`,
                  } : undefined}
                >
                  <DisplayBoundary><Rotator /></DisplayBoundary>
                </div>
              </div>

              <div
                className="display-timeline-section w-full flex-none overflow-hidden"
                style={{
                  height: stage.timelineHeight,
                  background: 'var(--display-timeline-surface)',
                }}
              >
                <PrayerTimeline connectionFailed={isConnectionFailed} asTable={isPortrait} />
              </div>

              <div className="pointer-events-none absolute inset-0 z-20 h-full w-full">
                <PrayerOverlay />
                <PostPrayerTableOverlay />
              </div>
            </div>
          )}

          {/* Downtime mode display */}
          {showDowntime && (
            <div
              ref={downtimeRef}
              className="absolute inset-0 h-full w-full"
              style={{ visibility: displayMode === 'downtime' ? 'visible' : 'hidden' }}
            >
              <DowntimeDisplay />
            </div>
          )}

          {/* Over both screens, so an athan still shows when off-peak mode is switched on by hand. */}
          <AthanOverlay />
        </div>
      </div>
    </div>
  );
}

export default function Display() {
  return <DisplayContent />;
}
