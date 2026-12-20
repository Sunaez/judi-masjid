import SectionShell from '../../IndexComponents/SectionShell'
import UsefulLinks from '../../IndexComponents/UsefulLinks'
import { pageMetadata } from '@/lib/site'

export const metadata = pageMetadata({
  title: 'Islamic resources',
  description: 'Islamic learning, media and community links recommended by Al-Judi Masjid, Birmingham.',
  path: '/resources',
})

export default function ResourcesPage() {
  return (
    <SectionShell eyebrow="Resources" title="Useful links">
      <UsefulLinks />
    </SectionShell>
  )
}
