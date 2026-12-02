import { randomBytes } from 'node:crypto'
import { factories } from '@strapi/strapi'

type CreateCoreControllerArg = Parameters<
  typeof factories.createCoreController
>[0]

const UID = 'api::event.event'

function getUserId(ctx: any): number | null {
  const id = ctx.state.user?.id
  return typeof id === 'number' ? id : null
}

function getBody(ctx: any): Record<string, unknown> | null {
  const body = ctx.request.body
  return body && typeof body === 'object' && !Array.isArray(body) ? body : null
}

function serializeEvent(event: Record<string, unknown>) {
  return {
    id: event.id,
    title: event.title,
    status: event.status,
    expiresAt: event.expiresAt,
    createdAt: event.createdAt,
    updatedAt: event.updatedAt,
  }
}

function parseExpiry(value: unknown): string | null | undefined {
  if (value === undefined) return undefined
  if (value === null || value === '') return null
  if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) {
    return undefined
  }
  return new Date(value).toISOString()
}

export default factories.createCoreController(
  UID as CreateCoreControllerArg,
  ({ strapi }) => ({
    async findMine(ctx) {
      const ownerId = getUserId(ctx)
      if (!ownerId) return ctx.unauthorized()

      const events = await strapi.entityService.findMany(UID, {
        filters: { owner: { id: { $eq: ownerId } } },
        fields: [
          'id',
          'title',
          'status',
          'expiresAt',
          'createdAt',
          'updatedAt',
        ],
        sort: { createdAt: 'desc' },
        limit: 100,
      })

      ctx.body = { data: events.map(serializeEvent) }
    },

    async findMineById(ctx) {
      const ownerId = getUserId(ctx)
      if (!ownerId) return ctx.unauthorized()

      const events = await strapi.entityService.findMany(UID, {
        filters: {
          id: { $eq: Number(ctx.params.id) },
          owner: { id: { $eq: ownerId } },
        },
        fields: [
          'id',
          'title',
          'status',
          'expiresAt',
          'createdAt',
          'updatedAt',
        ],
        limit: 1,
      })
      const event = events[0]

      if (!event) return ctx.notFound('Événement introuvable.')
      ctx.body = { data: serializeEvent(event) }
    },

    async createMine(ctx) {
      const ownerId = getUserId(ctx)
      if (!ownerId) return ctx.unauthorized()

      const body = getBody(ctx)
      const title = typeof body?.title === 'string' ? body.title.trim() : ''
      if (!title || title.length > 120) {
        return ctx.badRequest(
          'Le titre est obligatoire et limité à 120 caractères.'
        )
      }

      const expiresAt = parseExpiry(body?.expiresAt)
      if (body?.expiresAt !== undefined && expiresAt === undefined) {
        return ctx.badRequest('La date d’expiration est invalide.')
      }

      const event = await strapi.entityService.create(UID, {
        data: {
          title,
          status: 'draft',
          shareToken: randomBytes(32).toString('base64url'),
          owner: ownerId,
          ...(expiresAt !== undefined ? { expiresAt } : {}),
        },
      })

      ctx.status = 201
      ctx.body = { data: serializeEvent(event) }
    },

    async updateMine(ctx) {
      const ownerId = getUserId(ctx)
      if (!ownerId) return ctx.unauthorized()

      const eventId = Number(ctx.params.id)
      if (!Number.isSafeInteger(eventId) || eventId < 1) {
        return ctx.notFound('Événement introuvable.')
      }

      const events = await strapi.entityService.findMany(UID, {
        filters: {
          id: { $eq: eventId },
          owner: { id: { $eq: ownerId } },
        },
        fields: [
          'id',
          'title',
          'status',
          'expiresAt',
          'createdAt',
          'updatedAt',
        ],
        limit: 1,
      })
      const event = events[0]

      if (!event) return ctx.notFound('Événement introuvable.')
      if (event.status === 'closed') {
        return ctx.badRequest('Un événement fermé ne peut plus être modifié.')
      }

      const body = getBody(ctx)
      if (!body) return ctx.badRequest('Corps de requête invalide.')

      const data: Record<string, unknown> = {}
      if (body.title !== undefined) {
        const title = typeof body.title === 'string' ? body.title.trim() : ''
        if (!title || title.length > 120) {
          return ctx.badRequest(
            'Le titre est obligatoire et limité à 120 caractères.'
          )
        }
        data.title = title
      }

      if (body.expiresAt !== undefined) {
        const expiresAt = parseExpiry(body.expiresAt)
        if (expiresAt === undefined) {
          return ctx.badRequest('La date d’expiration est invalide.')
        }
        data.expiresAt = expiresAt
      }

      if (Object.keys(data).length === 0) {
        return ctx.badRequest('Aucun champ modifiable fourni.')
      }

      const updated = await strapi.entityService.update(UID, event.id, { data })
      ctx.body = { data: serializeEvent(updated) }
    },

    async closeMine(ctx) {
      const ownerId = getUserId(ctx)
      if (!ownerId) return ctx.unauthorized()

      const eventId = Number(ctx.params.id)
      if (!Number.isSafeInteger(eventId) || eventId < 1) {
        return ctx.notFound('Événement introuvable.')
      }

      const events = await strapi.entityService.findMany(UID, {
        filters: {
          id: { $eq: eventId },
          owner: { id: { $eq: ownerId } },
        },
        fields: [
          'id',
          'title',
          'status',
          'expiresAt',
          'createdAt',
          'updatedAt',
        ],
        limit: 1,
      })
      const event = events[0]

      if (!event) return ctx.notFound('Événement introuvable.')
      if (event.status === 'closed') {
        ctx.body = { data: serializeEvent(event) }
        return
      }

      const updated = await strapi.entityService.update(UID, event.id, {
        data: { status: 'closed' },
      })
      ctx.body = { data: serializeEvent(updated) }
    },
  })
)
