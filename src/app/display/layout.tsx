import './display.css';
import { ThemeProvider } from './ThemeProvider';
import DisplayPrayerTimesProvider from './context/DisplayPrayerTimesProvider';
import { DebugProvider } from './context/DebugContext';
import AutoReloadOnNewVersion from './Components/AutoReloadOnNewVersion';
import DisplayBoundary from './Components/DisplayBoundary';
import TimetablePrefetch from './Components/TimetablePrefetch';
import KioskLifecycle from './Components/KioskLifecycle';
import { Poppins } from 'next/font/google';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  // The root layout's template appends " · Al-Judi Masjid".
  title: 'Display',
  // The kiosk screen isn't a page for visitors; keep it out of search results.
  robots: { index: false, follow: false },
};

const poppins = Poppins({
  subsets: ['latin'],
  weight: ['400', '700'],
  variable: '--font-poppins',
});

const getDeploymentVersion = () =>
  process.env.VERCEL_GIT_COMMIT_SHA ??
  process.env.VERCEL_DEPLOYMENT_ID ??
  'development';

export default function DisplayLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const deploymentVersion = getDeploymentVersion();

  return (
    <DisplayPrayerTimesProvider>
      <DebugProvider>
        <main className={`public-theme display-root ${poppins.variable}`}>
          <AutoReloadOnNewVersion currentVersion={deploymentVersion} />
          <TimetablePrefetch />
          <KioskLifecycle />
          <DisplayBoundary><ThemeProvider>{children}</ThemeProvider></DisplayBoundary>
        </main>
      </DebugProvider>
    </DisplayPrayerTimesProvider>
  );
}
