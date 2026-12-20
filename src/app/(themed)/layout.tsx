// src/app/(themed)/layout.tsx
// Theme for the public site, admin and test pages. Prayer times are provided by the
// layouts that need them: (site)/layout.tsx and test-prayer-transition/layout.tsx.
import './themed.css'
import { ThemeProvider } from './ThemeProvider'

export default function ThemedLayout({ children }: { children: React.ReactNode }) {
  return <ThemeProvider>{children}</ThemeProvider>
}
