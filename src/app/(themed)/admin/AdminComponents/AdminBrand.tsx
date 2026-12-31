import Link from 'next/link'

export default function AdminBrand({ href }: { href: string }) {
  return (
    <Link href={href} className="admin-brand">
      <span className="admin-brand-mark" aria-hidden="true">
        <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M7 26V16h20v10M9 16c0-5 5-6 8-11 3 5 8 6 8 11M17 5V2M14 26v-6q3-5 6 0v6M3 26V9M1 10h4M3 9V5M1 26h28" /></svg>
      </span>
      <span>Al-Judi Masjid<span className="admin-brand-caption">Admin</span></span>
    </Link>
  )
}
