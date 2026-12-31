'use client'

import type { ReactNode } from 'react'

import AdminAuthGuard from '../AdminComponents/AdminAuthGuard'
import AdminShell from '../AdminComponents/AdminShell'

export default function AdminDashboardLayout({ children }: { children: ReactNode }) {
  return <AdminAuthGuard><AdminShell>{children}</AdminShell></AdminAuthGuard>
}
