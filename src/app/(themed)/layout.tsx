// src/app/(themed)/layout.tsx
// Theme for the public site and the admin. Prayer times are provided by the layout that needs
// them: (site)/layout.tsx.
import './themed.css'
import { ThemeProvider } from './ThemeProvider'

export default function ThemedLayout({ children }: { children: React.ReactNode }) {
  return <ThemeProvider>{children}</ThemeProvider>
}
