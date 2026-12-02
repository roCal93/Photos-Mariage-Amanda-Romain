/**
 * photo controller
 */

import { factories } from '@strapi/strapi'

type CreateCoreControllerArg = Parameters<
  typeof factories.createCoreController
>[0]

export default factories.createCoreController(
  'api::photo.photo' as CreateCoreControllerArg,
  ({ strapi }) => ({
    async find(ctx) {
      const filters = ctx.query.filters
      ctx.query.filters = {
        $and: [
          ...(filters ? [filters] : []),
          { event: { $null: true } },
        ],
      }

      return super.find(ctx)
    },

    async findOne(ctx) {
      const photo = await strapi.documents('api::photo.photo').findOne({
        documentId: ctx.params.documentId,
        fields: ['id'],
        populate: { event: { fields: ['id'] } },
      })

      if (!photo || photo.event) return ctx.notFound()

      return super.findOne(ctx)
    },
  })
)