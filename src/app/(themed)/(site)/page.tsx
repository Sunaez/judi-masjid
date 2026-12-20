import HomeContent from '../IndexComponents/HomeContent'
import { SITE_DESCRIPTION, pageMetadata } from '@/lib/site'

export const metadata = pageMetadata({
  title: { absolute: 'Al-Judi Masjid · Dudley Road, Birmingham' },
  description: SITE_DESCRIPTION,
  path: '/',
})

export default function HomePage() {
  return <HomeContent />
}
