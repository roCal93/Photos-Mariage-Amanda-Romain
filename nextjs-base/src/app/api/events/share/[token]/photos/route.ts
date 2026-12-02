import { NextRequest, NextResponse } from 'next/server'
import { enforcePublicApiOrigin } from '@/lib/public-api-security'
import { checkRateLimit, getClientIpFromHeaders } from '@/lib/rate-limit'
import {
  isValidShareToken,
  requestEventService,
} from '@/lib/event-service'

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const originError = enforcePublicApiOrigin(request)
  if (originError) return originError

  const { token } = await context.params
  if (!isValidShareToken(token)) {
    return NextResponse.json(
      { error: 'Galerie introuvable ou expirée.' },
      { status: 404 }
    )
  }

  const clientIp = getClientIpFromHeaders(request.headers)
  const rateLimit = await checkRateLimit({
    key: `event-publish:${clientIp}:${token}`,
    limit: 20,
    windowMs: 10 * 60 * 1000,
  })
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: 'Trop de dépôts. Réessaie dans quelques minutes.' },
      { status: 429 }
    )
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json(
      { error: 'Corps de requête invalide.' },
      { status: 400 }
    )
  }

  try {
    const response = await requestEventService(
      `/events/share/${encodeURIComponent(token)}/photos`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }
    )
    const payload = await response.json().catch(() => null)
    return NextResponse.json(
      payload ?? { error: 'Réponse invalide du service événement.' },
      {
        status: response.status,
        headers: { 'Cache-Control': 'private, no-store' },
      }
    )
  } catch (error) {
    console.error('Unable to publish photos to shared event:', error)
    return NextResponse.json(
      { error: 'Le service de galerie est temporairement indisponible.' },
      { status: 502 }
    )
  }
}
