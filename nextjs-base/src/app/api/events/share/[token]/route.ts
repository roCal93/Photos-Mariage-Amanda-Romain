import { NextRequest, NextResponse } from 'next/server'
import { checkRateLimit, getClientIpFromHeaders } from '@/lib/rate-limit'
import {
  isValidShareToken,
  requestEventService,
} from '@/lib/event-service'

export const dynamic = 'force-dynamic'

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params
  if (!isValidShareToken(token)) {
    return NextResponse.json(
      { error: 'Galerie introuvable ou expirée.' },
      { status: 404 }
    )
  }

  const clientIp = getClientIpFromHeaders(request.headers)
  const rateLimit = await checkRateLimit({
    key: `event-gallery:${clientIp}:${token}`,
    limit: 120,
    windowMs: 10 * 60 * 1000,
  })
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: 'Trop de consultations. Réessaie dans quelques minutes.' },
      { status: 429 }
    )
  }

  try {
    const response = await requestEventService(
      `/events/share/${encodeURIComponent(token)}`
    )
    const body = await response.json().catch(() => null)
    return NextResponse.json(
      body ?? { error: 'Réponse invalide du service événement.' },
      {
        status: response.status,
        headers: { 'Cache-Control': 'private, no-store' },
      }
    )
  } catch (error) {
    console.error('Unable to fetch shared event gallery:', error)
    return NextResponse.json(
      { error: 'Le service de galerie est temporairement indisponible.' },
      { status: 502 }
    )
  }
}
