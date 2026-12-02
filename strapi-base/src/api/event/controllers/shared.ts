import { createReadStream } from 'node:fs'
import { open, stat } from 'node:fs/promises'
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { factories } from '@strapi/strapi'

type CreateCoreControllerArg = Parameters<
  typeof factories.createCoreController
>[0]
type StreamRequestInit = RequestInit & { duplex: 'half' }
type MultipartFile = {
  filepath: string
  originalFilename?: string | null
  mimetype?: string | null
}

const EVENT_UID = 'api::event.event'
const PHOTO_UID = 'api::photo.photo'
const SHARE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/
const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
])
const MAX_IMAGE_SIZE = 30 * 1024 * 1024
const UPLOAD_RATE_LIMIT = 20
const UPLOAD_RATE_WINDOW_MS = 10 * 60 * 1000
const localUploadRateLimits = new Map<
  string,
  { count: number; resetAt: number }
>()

function isInternalRequest(ctx: any): boolean {
  const expected = process.env.PHOTO_SHARE_INTERNAL_API_SECRET
  const received = ctx.request.headers['x-photo-share-internal']
  if (
    typeof expected !== 'string' ||
    expected.length < 32 ||
    expected === 'replace-with-a-random-secret-at-least-32-characters' ||
    typeof received !== 'string'
  ) {
    return false
  }

  const expectedBuffer = Buffer.from(expected)
  const receivedBuffer = Buffer.from(received)
  return (
    expectedBuffer.length === receivedBuffer.length &&
    timingSafeEqual(expectedBuffer, receivedBuffer)
  )
}

function getUploadedFile(files: unknown): MultipartFile | null {
  if (!files || typeof files !== 'object') return null

  const file = (files as Record<string, unknown>).file
  if (Array.isArray(file)) {
    return (file[0] as MultipartFile | undefined) ?? null
  }
  return (file as MultipartFile | null) ?? null
}

async function findActiveEvent(strapi: any, token: unknown) {
  if (typeof token !== 'string' || !SHARE_TOKEN_PATTERN.test(token)) {
    return null
  }

  const events = await strapi.entityService.findMany(EVENT_UID, {
    filters: {
      shareToken: { $eq: token },
      status: { $eq: 'active' },
    },
    fields: ['id', 'title', 'expiresAt'],
    limit: 1,
  })
  const event = events[0]

  if (
    !event ||
    (event.expiresAt && new Date(event.expiresAt).getTime() <= Date.now())
  ) {
    return null
  }

  return event
}

function getCdnOrigin(): string | null {
  try {
    const url = new URL(process.env.BUNNY_CDN_URL || '')
    return url.protocol === 'https:' ? url.origin : null
  } catch {
    return null
  }
}

function getCdnFileUrl(path: string): string | null {
  const cdnUrl = process.env.BUNNY_CDN_URL
  if (!cdnUrl) return null

  try {
    const base = cdnUrl.replace(/\/+$/, '')
    return `${base}/${path}`
  } catch {
    return null
  }
}

function getImageExtension(mime: string) {
  if (mime === 'image/jpeg') return 'jpg'
  if (mime === 'image/png') return 'png'
  if (mime === 'image/webp') return 'webp'
  return null
}

async function hasMatchingImageSignature(file: MultipartFile) {
  if (!file.mimetype) return false
  const handle = await open(file.filepath, 'r')
  const signature = Buffer.alloc(12)
  try {
    await handle.read(signature, 0, signature.length, 0)
  } finally {
    await handle.close()
  }

  if (file.mimetype === 'image/jpeg') {
    return (
      signature[0] === 0xff &&
      signature[1] === 0xd8 &&
      signature[2] === 0xff
    )
  }
  if (file.mimetype === 'image/png') {
    return signature
      .subarray(0, 8)
      .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  }
  return (
    file.mimetype === 'image/webp' &&
    signature.toString('ascii', 0, 4) === 'RIFF' &&
    signature.toString('ascii', 8, 12) === 'WEBP'
  )
}

function getBody(ctx: any): Record<string, unknown> | null {
  const body = ctx.request.body
  return body && typeof body === 'object' && !Array.isArray(body) ? body : null
}

async function checkUploadRateLimit(strapi: any, key: string) {
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN

  if (redisUrl && redisToken) {
    try {
      const encodedKey = encodeURIComponent(key)
      const headers = { Authorization: `Bearer ${redisToken}` }
      const increment = await fetch(
        `${redisUrl.replace(/\/$/, '')}/incr/${encodedKey}`,
        { method: 'POST', headers, cache: 'no-store' }
      )
      if (!increment.ok) throw new Error(`Upstash INCR failed (${increment.status}).`)
      const incrementBody = (await increment.json()) as { result?: number }
      const count = Number(incrementBody.result)

      if (count === 1) {
        const expire = await fetch(
          `${redisUrl.replace(/\/$/, '')}/pexpire/${encodedKey}/${UPLOAD_RATE_WINDOW_MS}`,
          { method: 'POST', headers, cache: 'no-store' }
        )
        if (!expire.ok) throw new Error(`Upstash PEXPIRE failed (${expire.status}).`)
      }

      return count <= UPLOAD_RATE_LIMIT
    } catch (error) {
      strapi.log.warn(
        'Shared upload rate-limit store unavailable; using local fallback.',
        error
      )
    }
  }

  const now = Date.now()
  const current = localUploadRateLimits.get(key)
  if (!current || current.resetAt <= now) {
    localUploadRateLimits.set(key, {
      count: 1,
      resetAt: now + UPLOAD_RATE_WINDOW_MS,
    })
    return true
  }

  current.count += 1
  if (localUploadRateLimits.size > 2000) {
    for (const [entryKey, entry] of localUploadRateLimits) {
      if (entry.resetAt <= now) localUploadRateLimits.delete(entryKey)
    }
  }
  return current.count <= UPLOAD_RATE_LIMIT
}

export default factories.createCoreController(
  EVENT_UID as CreateCoreControllerArg,
  ({ strapi }) => ({
    async getShared(ctx) {
      if (!isInternalRequest(ctx)) return ctx.unauthorized()

      const event = await findActiveEvent(strapi, ctx.params.token)
      if (!event) return ctx.notFound('Galerie introuvable ou expirée.')

      const page = Number(ctx.query.page ?? 1)
      const pageSize = Number(ctx.query.pageSize ?? 48)
      if (
        !Number.isInteger(page) ||
        page < 1 ||
        !Number.isInteger(pageSize) ||
        pageSize < 1 ||
        pageSize > 48
      ) {
        return ctx.badRequest('Pagination invalide.')
      }

      const photos = await strapi.entityService.findMany(PHOTO_UID, {
        filters: {
          event: { id: { $eq: event.id } },
          visibility: { $eq: 'public' },
          moderationStatus: { $eq: 'approved' },
          externalUrl: { $notNull: true },
        },
        fields: [
          'id',
          'title',
          'slug',
          'mediaType',
          'externalUrl',
          'externalMime',
          'externalWidth',
          'externalHeight',
          'caption',
          'authorName',
          'takenAt',
          'createdAt',
        ],
        sort: ['takenAt:desc', 'createdAt:desc'],
        start: (page - 1) * pageSize,
        limit: pageSize,
        publicationState: 'live',
      })

      ctx.body = {
        data: {
          event: { title: event.title, expiresAt: event.expiresAt },
          photos,
        },
      }
    },

    async uploadSharedPhoto(ctx) {
      const event = await findActiveEvent(strapi, ctx.params.token)
      if (!event) return ctx.notFound('Galerie introuvable ou expirée.')

      const clientIp =
        typeof ctx.request.ip === 'string' ? ctx.request.ip : 'unknown'
      const allowed = await checkUploadRateLimit(
        strapi,
        `event-upload:${event.id}:${clientIp}`
      )
      if (!allowed) {
        ctx.status = 429
        ctx.set('Retry-After', '600')
        ctx.body = { error: 'Trop de dépôts. Réessaie dans quelques minutes.' }
        return
      }

      const file = getUploadedFile(ctx.request.files)
      const authorName =
        typeof ctx.request.body?.authorName === 'string'
          ? ctx.request.body.authorName.trim()
          : ''

      if (!file || !authorName || authorName.length > 80) {
        return ctx.badRequest('Fichier ou nom invalide.')
      }
      if (!file.mimetype || !ALLOWED_IMAGE_TYPES.has(file.mimetype)) {
        return ctx.badRequest('Seules les images JPEG, PNG et WebP sont acceptées.')
      }

      const fileStats = await stat(file.filepath)
      if (fileStats.size <= 0 || fileStats.size > MAX_IMAGE_SIZE) {
        return ctx.badRequest('Chaque image doit faire moins de 30 Mo.')
      }
      if (!(await hasMatchingImageSignature(file))) {
        return ctx.badRequest('Le contenu du fichier ne correspond pas à son format.')
      }

      const storageZone = process.env.BUNNY_STORAGE_ZONE
      const apiKey = process.env.BUNNY_API_KEY
      const cdnUrl = process.env.BUNNY_CDN_URL
      const storageEndpoint =
        process.env.BUNNY_STORAGE_ENDPOINT || 'https://storage.bunnycdn.com'
      if (!storageZone || !apiKey || !cdnUrl || !getCdnOrigin()) {
        strapi.log.error(
          'Bunny.net is not configured for shared event uploads.'
        )
        return ctx.internalServerError('Le stockage photo n’est pas configuré.')
      }

      const extension = getImageExtension(file.mimetype)
      if (!extension) return ctx.badRequest('Format image non supporté.')

      const path = `events/${event.id}/images/${randomBytes(18).toString('hex')}.${extension}`
      const uploadUrl = `${storageEndpoint.replace(/\/$/, '')}/${storageZone}/${path}`
      const uploadResponse = await fetch(uploadUrl, {
        method: 'PUT',
        headers: {
          AccessKey: apiKey,
          'Content-Type': file.mimetype,
          'Content-Length': String(fileStats.size),
        },
        body: createReadStream(file.filepath),
        duplex: 'half',
      } as StreamRequestInit)

      if (!uploadResponse.ok) {
        strapi.log.error('Bunny.net rejected a shared event photo upload.', {
          status: uploadResponse.status,
          storageZone,
        })
        ctx.status = 502
        ctx.body = { error: 'L’envoi de la photo au stockage a échoué.' }
        return
      }

      const url = getCdnFileUrl(path)
      if (!url) {
        strapi.log.error('BUNNY_CDN_URL is invalid for shared event uploads.')
        return ctx.internalServerError('Le stockage photo est mal configuré.')
      }

      const filename = file.originalFilename || 'photo'
      ctx.status = 201
      ctx.body = {
        url,
        mime: file.mimetype,
        title: filename.replace(/\.[^.]+$/, '').trim().slice(0, 120) || 'photo',
      }
    },

    async createSharedPhotos(ctx) {
      if (!isInternalRequest(ctx)) return ctx.unauthorized()

      const event = await findActiveEvent(strapi, ctx.params.token)
      if (!event) return ctx.notFound('Galerie introuvable ou expirée.')

      const body = getBody(ctx)
      const authorName =
        typeof body?.authorName === 'string' ? body.authorName.trim() : ''
      const media = body?.externalMedia
      if (
        !authorName ||
        authorName.length > 80 ||
        !Array.isArray(media) ||
        media.length < 1 ||
        media.length > 20
      ) {
        return ctx.badRequest('Données de publication invalides.')
      }

      const cdnUrl = process.env.BUNNY_CDN_URL
      const cdnOrigin = getCdnOrigin()
      if (!cdnUrl || !cdnOrigin) {
        strapi.log.error('BUNNY_CDN_URL is not configured for shared event photos.')
        return ctx.internalServerError('Le stockage photo n’est pas configuré.')
      }
      const cdnPathPrefix = new URL(cdnUrl).pathname.replace(/\/+$/, '')

      const normalizedMedia: Array<{
        url: string
        mime: string
        title: string
        width?: number
        height?: number
      }> = []

      for (const [index, item] of media.entries()) {
        if (!item || typeof item !== 'object') {
          return ctx.badRequest('Un média envoyé est invalide.')
        }

        const url = typeof item.url === 'string' ? item.url : ''
        const mime = typeof item.mime === 'string' ? item.mime : ''
        let parsedUrl: URL
        try {
          parsedUrl = new URL(url)
        } catch {
          return ctx.badRequest('URL de média invalide.')
        }

        if (
          parsedUrl.origin !== cdnOrigin ||
          !parsedUrl.pathname.startsWith(
            `${cdnPathPrefix}/events/${event.id}/images/`
          ) ||
          !ALLOWED_IMAGE_TYPES.has(mime)
        ) {
          return ctx.badRequest(
            'Le média ne provient pas du stockage de cet événement.'
          )
        }

        normalizedMedia.push({
          url,
          mime,
          title:
            typeof item.title === 'string' && item.title.trim()
              ? item.title.trim().slice(0, 120)
              : `photo-${index + 1}`,
          ...(Number.isSafeInteger(item.width) && item.width > 0
            ? { width: item.width }
            : {}),
          ...(Number.isSafeInteger(item.height) && item.height > 0
            ? { height: item.height }
            : {}),
        })
      }

      const createdPhotos = []
      for (const item of normalizedMedia) {
        const photo = await strapi.entityService.create(PHOTO_UID, {
          data: {
            title: item.title,
            slug: `${Date.now()}-${randomBytes(8).toString('hex')}`,
            authorName,
            visibility: 'public',
            moderationStatus: 'approved',
            mediaType: 'image',
            externalUrl: item.url,
            externalMime: item.mime,
            externalWidth: item.width ?? null,
            externalHeight: item.height ?? null,
            event: event.id,
            publishedAt: new Date(),
          },
        })
        createdPhotos.push({
          id: photo.id,
          title: photo.title,
          externalUrl: photo.externalUrl,
          externalMime: photo.externalMime,
          authorName: photo.authorName,
          createdAt: photo.createdAt,
        })
      }

      ctx.status = 201
      ctx.body = { data: createdPhotos }
    },
  })
)
