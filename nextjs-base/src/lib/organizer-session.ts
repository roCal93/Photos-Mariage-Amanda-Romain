import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { DEFAULT_STRAPI_URL } from '@/lib/constants'

export const ORGANIZER_SESSION_COOKIE = 'photo_share_session'
const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60

function getStrapiUrl() {
  return (
    process.env.STRAPI_URL ||
    process.env.NEXT_PUBLIC_STRAPI_URL ||
    DEFAULT_STRAPI_URL
  ).replace(/\/$/, '')
}

export async function getOrganizerJwt() {
  return (await cookies()).get(ORGANIZER_SESSION_COOKIE)?.value
}

export async function requestStrapiOrganizer(
  path: string,
  jwt: string,
  init: RequestInit = {}
) {
  const headers = new Headers(init.headers)
  if (jwt) {
    headers.set('Authorization', `Bearer ${jwt}`)
  } else {
    headers.delete('Authorization')
  }
  if (init.body && !(init.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json')
  }
  return fetch(`${getStrapiUrl()}${path}`, {
    ...init,
    headers,
    cache: 'no-store',
  })
}

function getJwtMaxAge(jwt: string) {
  try {
    const payload = JSON.parse(
      Buffer.from(jwt.split('.')[1] || '', 'base64url').toString('utf8')
    ) as { exp?: unknown }
    if (typeof payload.exp === 'number') {
      return Math.max(
        0,
        Math.min(SESSION_MAX_AGE_SECONDS, payload.exp - Math.floor(Date.now() / 1000))
      )
    }
  } catch {
    return SESSION_MAX_AGE_SECONDS
  }
  return SESSION_MAX_AGE_SECONDS
}

export function setOrganizerSession(response: NextResponse, jwt: string) {
  response.cookies.set(ORGANIZER_SESSION_COOKIE, jwt, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: getJwtMaxAge(jwt),
  })
}

export function clearOrganizerSession(response: NextResponse) {
  response.cookies.set(ORGANIZER_SESSION_COOKIE, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  })
}
