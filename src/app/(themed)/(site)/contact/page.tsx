import { Building2, Mail, MapPin, Phone } from 'lucide-react'

import SectionShell from '../../IndexComponents/SectionShell'
import { SITE_EMAIL, SITE_MAP_URL, pageMetadata } from '@/lib/site'

export const metadata = pageMetadata({
  title: 'Contact',
  description:
    'Visit or contact Al-Judi Masjid at 298 Dudley Road, Birmingham B18 4HL: directions, email and Sharia inquiries.',
  path: '/contact',
})

const contactCards = [
  { label: 'Visit', value: '298 Dudley Rd, Birmingham B18 4HL', href: SITE_MAP_URL, Icon: MapPin },
  { label: 'Sharia inquiries', value: '07734 155 096', href: 'tel:07734155096', Icon: Phone },
  { label: 'Mosque email', value: SITE_EMAIL, href: `mailto:${SITE_EMAIL}`, Icon: Mail },
]

export default function ContactPage() {
  return (
    <SectionShell eyebrow="Contact" title="Get in touch with Al Judi Masjid">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="grid gap-4 md:grid-cols-3">
          {contactCards.map(({ label, value, href, Icon }) => (
            <a
              key={label}
              href={href}
              target={href.startsWith('http') ? '_blank' : undefined}
              rel={href.startsWith('http') ? 'noopener noreferrer' : undefined}
              className="group rounded-lg border border-[var(--secondary-color)] bg-[var(--background-end)] p-5 shadow-lg transition hover:-translate-y-0.5 hover:shadow-xl"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-md bg-[var(--accent-color)] text-[var(--background-end)]">
                <Icon className="h-5 w-5" />
              </span>
              <span className="mt-5 block text-sm font-semibold uppercase tracking-[0.16em] text-[var(--text-muted)]">
                {label}
              </span>
              <span className="mt-2 block text-lg font-bold leading-7 text-[var(--text-color)]">
                {value}
              </span>
            </a>
          ))}
        </div>

        <div className="rounded-lg border border-[var(--secondary-color)] bg-[var(--accent-color)] p-6 text-[var(--background-end)] shadow-lg">
          <Building2 className="h-10 w-10" />
          <h2 className="mt-4 text-2xl font-bold">Masjid contact</h2>
          <p className="mt-3 leading-7 opacity-85">
            For general masjid enquiries, prayer timetable questions, or community updates,
            contact the masjid directly.
          </p>
        </div>
      </div>
    </SectionShell>
  )
}
