import { randomBytes, timingSafeEqual } from 'node:crypto'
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
    shareToken: event.shareToken,
    billingStatus: event.billingStatus,
    stripeCheckoutSessionId: event.stripeCheckoutSessionId,
    paidAt: event.paidAt,
    storageLimitBytes: event.storageLimitBytes,
    createdAt: event.createdAt,
    updatedAt: event.updatedAt,
  }
}

function hasInternalAccess(ctx: any): boolean {
  const expected = process.env.PHOTO_SHARE_INTERNAL_API_SECRET
  const received = ctx.request.headers['x-photo-share-internal']
  if (
    typeof expected !== 'string' ||
    expected.length < 32 ||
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
          'shareToken',
          'billingStatus',
          'stripeCheckoutSessionId',
          'paidAt',
          'storageLimitBytes',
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
          'shareToken',
          'billingStatus',
          'stripeCheckoutSessionId',
          'paidAt',
          'storageLimitBytes',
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
          'Le titre est obligatoire et limité à 120 caractères.',
        )
      }

      const event = await strapi.entityService.create(UID, {
        data: {
          title,
          status: 'draft',
          billingStatus: 'unpaid',
          storageLimitBytes: '10737418240',
          shareToken: randomBytes(32).toString('base64url'),
          owner: ownerId,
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
          'shareToken',
          'billingStatus',
          'stripeCheckoutSessionId',
          'paidAt',
          'storageLimitBytes',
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
      if (body.expiresAt !== undefined) {
        return ctx.badRequest(
          'La durée de la galerie commence à la confirmation du paiement.',
        )
      }

      const data: Record<string, unknown> = {}
      if (body.title !== undefined) {
        const title = typeof body.title === 'string' ? body.title.trim() : ''
        if (!title || title.length > 120) {
          return ctx.badRequest(
            'Le titre est obligatoire et limité à 120 caractères.',
          )
        }
        data.title = title
      }

      if (Object.keys(data).length === 0) {
        return ctx.badRequest('Aucun champ modifiable fourni.')
      }

      const updated = await strapi.entityService.update(UID, event.id, {
        data,
      })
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
          'shareToken',
          'billingStatus',
          'stripeCheckoutSessionId',
          'paidAt',
          'storageLimitBytes',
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

    async saveCheckoutSession(ctx) {
      if (!hasInternalAccess(ctx)) return ctx.unauthorized()

      const eventId = Number(ctx.params.id)
      const body = getBody(ctx)
      const ownerId = Number(body?.ownerId)
      const sessionId = body?.sessionId
      const expectedSessionId = body?.expectedSessionId
      if (
        !Number.isSafeInteger(eventId) ||
        eventId < 1 ||
        !Number.isSafeInteger(ownerId) ||
        ownerId < 1 ||
        typeof sessionId !== 'string' ||
        !/^cs_(test|live)_[A-Za-z0-9]+$/.test(sessionId) ||
        (expectedSessionId !== null &&
          (typeof expectedSessionId !== 'string' ||
            !/^cs_(test|live)_[A-Za-z0-9]+$/.test(expectedSessionId)))
      ) {
        return ctx.badRequest('Données de session de paiement invalides.')
      }

      const events = await strapi.entityService.findMany(UID, {
        filters: {
          id: { $eq: eventId },
          owner: { id: { $eq: ownerId } },
        },
        fields: ['id', 'status', 'billingStatus', 'stripeCheckoutSessionId'],
        limit: 1,
      })
      const event = events[0]
      if (!event) return ctx.notFound('Événement introuvable.')
      if (event.status === 'closed' || event.billingStatus === 'paid') {
        return ctx.badRequest('Cet événement ne peut pas être payé.')
      }
      if (event.stripeCheckoutSessionId === sessionId) {
        ctx.body = { data: { saved: true } }
        return
      }
      if (event.stripeCheckoutSessionId !== expectedSessionId) {
        ctx.status = 409
        ctx.body = {
          error: 'Une autre session de paiement a déjà été créée.',
        }
        return
      }

      await strapi.entityService.update(UID, event.id, {
        data: { stripeCheckoutSessionId: sessionId },
      })
      ctx.body = { data: { saved: true } }
    },

    async fulfillPayment(ctx) {
      if (!hasInternalAccess(ctx)) return ctx.unauthorized()

      const body = getBody(ctx)
      const eventId = Number(body?.eventId)
      const ownerId = Number(body?.ownerId)
      const sessionId = body?.sessionId
      const paymentIntentId = body?.paymentIntentId
      if (
        !Number.isSafeInteger(eventId) ||
        eventId < 1 ||
        !Number.isSafeInteger(ownerId) ||
        ownerId < 1 ||
        typeof sessionId !== 'string' ||
        !/^cs_(test|live)_[A-Za-z0-9]+$/.test(sessionId) ||
        (paymentIntentId !== null && typeof paymentIntentId !== 'string')
      ) {
        return ctx.badRequest('Données de paiement invalides.')
      }

      const events = await strapi.entityService.findMany(UID, {
        filters: {
          id: { $eq: eventId },
          owner: { id: { $eq: ownerId } },
        },
        fields: ['id', 'status', 'billingStatus', 'stripeCheckoutSessionId'],
        limit: 1,
      })
      const event = events[0]
      if (!event) return ctx.notFound('Événement introuvable.')

      if (
        event.billingStatus === 'paid' &&
        event.stripeCheckoutSessionId === sessionId
      ) {
        ctx.body = { data: { fulfilled: true, alreadyFulfilled: true } }
        return
      }

      if (
        event.status === 'closed' ||
        event.billingStatus === 'paid' ||
        event.stripeCheckoutSessionId !== sessionId
      ) {
        strapi.log.warn(
          'Ignoring a payment for a stale or closed event checkout.',
          {
            eventId,
            sessionId,
          },
        )
        ctx.body = { data: { fulfilled: false } }
        return
      }

      const paidAt = new Date()
      const expiresAt = new Date(paidAt.getTime() + 90 * 24 * 60 * 60 * 1000)
      await strapi.entityService.update(UID, event.id, {
        data: {
          status: 'active',
          billingStatus: 'paid',
          stripePaymentIntentId:
            typeof paymentIntentId === 'string' ? paymentIntentId : null,
          paidAt,
          expiresAt,
          storageLimitBytes: '10737418240',
        },
      })
      ctx.body = { data: { fulfilled: true, alreadyFulfilled: false } }
    },
  }),
)
