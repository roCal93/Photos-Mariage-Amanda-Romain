import { DEFAULT_STRAPI_URL } from '@/lib/constants'

export const SHARE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/

export function isValidShareToken(token: string) {
  return SHARE_TOKEN_PATTERN.test(token)
}

export async function requestEventService(
  path: string,
  init: RequestInit = {}
) {
  const apiUrl =
    process.env.STRAPI_URL ||
    process.env.NEXT_PUBLIC_STRAPI_URL ||
    DEFAULT_STRAPI_URL
  const internalSecret = process.env.PHOTO_SHARE_INTERNAL_API_SECRET

  if (
    !internalSecret ||
    internalSecret.length < 32 ||
    internalSecret ===
      'replace-with-a-random-secret-at-least-32-characters'
  ) {
    throw new Error('PHOTO_SHARE_INTERNAL_API_SECRET must be configured.')
  }

  const headers = new Headers(init.headers)
  headers.set('x-photo-share-internal', internalSecret)

  return fetch(`${apiUrl.replace(/\/$/, '')}/api${path}`, {
    ...init,
    headers,
    cache: 'no-store',
  })
}
