import { Layout } from '@/components/layout'
import { OrganizerAuthForm } from '@/components/photo-share/OrganizerAuthForm'

export const dynamic = 'force-dynamic'

export async function generateMetadata() {
  return {
    title: 'Espace organisateur',
    robots: { index: false, follow: false },
  }
}

export default async function OrganizerLoginPage({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  return (
    <Layout locale={locale}>
      <main className="flex min-h-screen items-center justify-center bg-stone-50 px-4 py-12">
        <OrganizerAuthForm locale={locale} />
      </main>
    </Layout>
  )
}
