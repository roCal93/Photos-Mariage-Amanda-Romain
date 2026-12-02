import type { Core } from '@strapi/strapi'

async function ensureRolePermissions(
  strapi: Core.Strapi,
  roleType: 'public' | 'authenticated',
  actions: string[]
) {
  const role = await strapi.db.query('plugin::users-permissions.role').findOne({
    where: { type: roleType },
    select: ['id'],
  })

  if (!role?.id) {
    strapi.log.warn(
      `Users & Permissions role "${roleType}" not found; required API routes may return 403.`
    )
    return
  }

  const permissions = strapi.db.query('plugin::users-permissions.permission')
  for (const action of actions) {
    const existing = await permissions.findOne({
      where: { action, role: { id: role.id } },
      select: ['id'],
    })
    if (!existing) {
      await permissions.create({ data: { action, role: role.id } })
    }
  }
}

export default {
  /**
   * An asynchronous register function that runs before
   * your application is initialized.
   *
   * This gives you an opportunity to extend code.
   */
  register(/* { strapi }: { strapi: Core.Strapi } */) {},

  /**
   * An asynchronous bootstrap function that runs before
   * your application gets started.
   *
   * This gives you an opportunity to set up your data model,
   * run jobs, or perform some special logic.
   */
  async bootstrap({ strapi }: { strapi: Core.Strapi }) {
    // Keep mobile uploads correctly oriented before responsive formats are generated.
    strapi.config.set('plugin::upload.settings.autoOrientation', true)
    if (process.env.NODE_ENV !== 'production') {
      await ensureRolePermissions(strapi, 'public', [
        'api::photo.photo.find',
        'api::photo.photo.findOne',
      ])
    }
    await ensureRolePermissions(strapi, 'authenticated', [
      'api::event.event.findMine',
      'api::event.event.createMine',
      'api::event.event.findMineById',
      'api::event.event.updateMine',
      'api::event.event.closeMine',
    ])
  },
}
