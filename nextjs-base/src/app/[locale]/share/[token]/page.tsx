import { notFound } from 'next/navigation'
import { Layout } from '@/components/layout'
import { SharedEventGallery } from '@/components/photo-share/SharedEventGallery'
import { isValidShareToken, requestEventService } from '@/lib/event-service'

export const dynamic = 'force-dynamic'

export async function generateMetadata() {
  return {
    title: 'Galerie privée',
    robots: { index: false, follow: false },
  }
}

type SharedEventResponse = {
  data?: {
    event?: {
      title?: string
      expiresAt?: string | null
    }
    photos?: Array<{
      id: number
      title: string
      externalUrl: string
      externalMime: string
      authorName: string
      createdAt?: string
    }>
  }
}

export default async function SharedEventPage({
  params,
}: {
  params: Promise<{ locale: string; token: string }>
}) {
  const { locale, token } = await params
  if (!isValidShareToken(token)) notFound()

  let response: Response
  try {
    response = await requestEventService(
      `/events/share/${encodeURIComponent(token)}`
    )
  } catch (error) {
    console.error('Unable to load shared event:', error)
    throw new Error('La galerie est temporairement indisponible.')
  }

  if (response.status === 404) notFound()
  if (!response.ok) {
    throw new Error(`Impossible de charger la galerie (HTTP ${response.status}).`)
  }

  const payload = (await response.json()) as SharedEventResponse
  const event = payload.data?.event
  if (!event || !Array.isArray(payload.data?.photos)) {
    throw new Error('Réponse invalide du service de galerie.')
  }

  return (
    <Layout locale={locale}>
      <main className="mx-auto max-w-7xl px-4 py-10 md:px-8 md:py-14">
        <SharedEventGallery
          title={event.title || 'Galerie événement'}
          photos={payload.data.photos}
          shareToken={token}
        />
      </main>
    </Layout>
  )
}
