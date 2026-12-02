import { NextRequest, NextResponse } from 'next/server'
import { enforcePublicApiOrigin } from '@/lib/public-api-security'
import {
  getOrganizerJwt,
  requestStrapiOrganizer,
} from '@/lib/organizer-session'

const ACTIONS = new Set(['close'])

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  return proxyEventAction(request, context, 'PATCH')
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  return proxyEventAction(request, context, 'POST')
}

async function proxyEventAction(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
  method: 'PATCH' | 'POST'
) {
  const originError = enforcePublicApiOrigin(request)
  if (originError) return originError

  const jwt = await getOrganizerJwt()
  if (!jwt) {
    return NextResponse.json({ error: 'Connexion requise.' }, { status: 401 })
  }

  const { id } = await context.params
  if (!/^[1-9]\d*$/.test(id)) {
    return NextResponse.json(
      { error: 'Événement introuvable.' },
      { status: 404 }
    )
  }

  let action = ''
  let body: unknown
  if (method === 'POST') {
    try {
      const input = (await request.json()) as { action?: unknown }
      action = typeof input?.action === 'string' ? input.action : ''
    } catch {
      return NextResponse.json({ error: 'Données invalides.' }, { status: 400 })
    }
    if (!ACTIONS.has(action)) {
      return NextResponse.json({ error: 'Action invalide.' }, { status: 400 })
    }
  } else {
    try {
      body = await request.json()
    } catch {
      return NextResponse.json({ error: 'Données invalides.' }, { status: 400 })
    }
  }

  const path =
    method === 'POST' ? `/api/events/${id}/${action}` : `/api/events/${id}`

  try {
    const response = await requestStrapiOrganizer(path, jwt, {
      method,
      ...(method === 'PATCH' ? { body: JSON.stringify(body) } : {}),
    })
    const payload = await response.json().catch(() => null)
    return NextResponse.json(
      payload ?? { error: 'Réponse invalide du service événement.' },
      {
        status: response.status,
        headers: { 'Cache-Control': 'private, no-store' },
      }
    )
  } catch (error) {
    console.error('Unable to update organizer event:', error)
    return NextResponse.json(
      { error: 'Le service événement est temporairement indisponible.' },
      { status: 502 }
    )
  }
}
