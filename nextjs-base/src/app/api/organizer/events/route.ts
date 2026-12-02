import { NextRequest, NextResponse } from 'next/server'
import { enforcePublicApiOrigin } from '@/lib/public-api-security'
import {
  getOrganizerJwt,
  requestStrapiOrganizer,
} from '@/lib/organizer-session'

export async function GET() {
  const jwt = await getOrganizerJwt()
  if (!jwt) {
    return NextResponse.json({ error: 'Connexion requise.' }, { status: 401 })
  }

  try {
    const response = await requestStrapiOrganizer('/api/events/mine', jwt)
    const body = await response.json().catch(() => null)
    return NextResponse.json(
      body ?? { error: 'Réponse invalide du service événement.' },
      { status: response.status, headers: { 'Cache-Control': 'private, no-store' } }
    )
  } catch (error) {
    console.error('Unable to fetch organizer events:', error)
    return NextResponse.json(
      { error: 'Le service événement est temporairement indisponible.' },
      { status: 502 }
    )
  }
}

export async function POST(request: NextRequest) {
  const originError = enforcePublicApiOrigin(request)
  if (originError) return originError

  const jwt = await getOrganizerJwt()
  if (!jwt) {
    return NextResponse.json({ error: 'Connexion requise.' }, { status: 401 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Données invalides.' }, { status: 400 })
  }

  try {
    const response = await requestStrapiOrganizer('/api/events', jwt, {
      method: 'POST',
      body: JSON.stringify(body),
    })
    const payload = await response.json().catch(() => null)
    return NextResponse.json(
      payload ?? { error: 'Réponse invalide du service événement.' },
      { status: response.status, headers: { 'Cache-Control': 'private, no-store' } }
    )
  } catch (error) {
    console.error('Unable to create organizer event:', error)
    return NextResponse.json(
      { error: 'Le service événement est temporairement indisponible.' },
      { status: 502 }
    )
  }
}
