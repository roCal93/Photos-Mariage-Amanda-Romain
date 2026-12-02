import { NextRequest, NextResponse } from 'next/server'
import { enforcePublicApiOrigin } from '@/lib/public-api-security'
import { checkRateLimit, getClientIpFromHeaders } from '@/lib/rate-limit'
import {
  clearOrganizerSession,
  requestStrapiOrganizer,
  setOrganizerSession,
} from '@/lib/organizer-session'

type AuthResponse = {
  jwt?: unknown
  user?: {
    id?: number
    username?: string
    email?: string
  }
  error?: {
    message?: string
    details?: { errors?: Array<{ message?: string }> }
  }
}

function getErrorMessage(body: AuthResponse | null) {
  return (
    body?.error?.details?.errors?.[0]?.message ||
    body?.error?.message ||
    'Authentification impossible.'
  )
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ action: string }> }
) {
  const originError = enforcePublicApiOrigin(request)
  if (originError) return originError

  const { action } = await context.params
  if (!['login', 'register', 'logout'].includes(action)) {
    return NextResponse.json({ error: 'Action invalide.' }, { status: 404 })
  }

  if (action === 'logout') {
    const response = NextResponse.json({ ok: true })
    clearOrganizerSession(response)
    return response
  }

  const ip = getClientIpFromHeaders(request.headers)
  const limit = await checkRateLimit({
    key: `organizer-auth:${action}:${ip}`,
    limit: action === 'login' ? 10 : 5,
    windowMs: 15 * 60 * 1000,
  })
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Trop de tentatives. Réessaie dans quelques minutes.' },
      { status: 429 }
    )
  }

  let input: unknown
  try {
    input = await request.json()
  } catch {
    return NextResponse.json({ error: 'Données invalides.' }, { status: 400 })
  }

  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return NextResponse.json({ error: 'Données invalides.' }, { status: 400 })
  }
  const data = input as Record<string, unknown>
  const email = typeof data.email === 'string' ? data.email.trim() : ''
  const password = typeof data.password === 'string' ? data.password : ''

  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    password.length < 8 ||
    password.length > 128
  ) {
    return NextResponse.json(
      { error: 'Adresse e-mail ou mot de passe invalide (8 caractères minimum).' },
      { status: 400 }
    )
  }

  let path: string
  let payload: Record<string, string>
  if (action === 'login') {
    path = '/api/auth/local'
    payload = { identifier: email, password }
  } else {
    const username =
      typeof data.username === 'string' ? data.username.trim() : ''
    if (username.length < 3 || username.length > 50) {
      return NextResponse.json(
        { error: 'Le nom doit contenir entre 3 et 50 caractères.' },
        { status: 400 }
      )
    }
    path = '/api/auth/local/register'
    payload = { username, email, password }
  }

  try {
    const upstream = await requestStrapiOrganizer(path, '', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const body = (await upstream.json().catch(() => null)) as AuthResponse | null
    if (!upstream.ok || typeof body?.jwt !== 'string') {
      return NextResponse.json(
        { error: getErrorMessage(body) },
        { status: upstream.status || 502 }
      )
    }

    const response = NextResponse.json({
      user: {
        username: body.user?.username,
        email: body.user?.email,
      },
    })
    setOrganizerSession(response, body.jwt)
    return response
  } catch (error) {
    console.error('Organizer authentication service failed:', error)
    return NextResponse.json(
      { error: 'Le service de compte est temporairement indisponible.' },
      { status: 502 }
    )
  }
}
