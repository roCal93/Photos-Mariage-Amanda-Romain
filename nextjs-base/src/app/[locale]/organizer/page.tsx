import { Layout } from '@/components/layout'
import { OrganizerDashboard } from '@/components/photo-share/OrganizerDashboard'

export const dynamic = 'force-dynamic'

export async function generateMetadata() {
  return {
    title: 'Mes événements',
    robots: { index: false, follow: false },
  }
}

export default async function OrganizerPage({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  return (
    <Layout locale={locale}>
      <OrganizerDashboard locale={locale} />
    </Layout>
  )
}
