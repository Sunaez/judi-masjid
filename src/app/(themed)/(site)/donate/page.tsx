import DonationOptions from '../../IndexComponents/DonationOptions'
import SectionShell from '../../IndexComponents/SectionShell'
import { pageMetadata } from '@/lib/site'

export const metadata = pageMetadata({
  title: 'Donate',
  description:
    'Support Al-Judi Masjid, 298 Dudley Road, Birmingham. Give any amount, one-off or monthly, securely through Stripe.',
  path: '/donate',
})

export default function DonatePage() {
  return (
    <SectionShell eyebrow="Support the masjid" title="Donate">
      <DonationOptions variant="full" />
    </SectionShell>
  )
}
