export default {
  routes: [
    {
      method: 'GET',
      path: '/events/mine',
      handler: 'api::event.event.findMine',
    },
    {
      method: 'POST',
      path: '/events',
      handler: 'api::event.event.createMine',
    },
    {
      method: 'GET',
      path: '/events/:id',
      handler: 'api::event.event.findMineById',
    },
    {
      method: 'PATCH',
      path: '/events/:id',
      handler: 'api::event.event.updateMine',
    },
    {
      method: 'POST',
      path: '/events/:id/close',
      handler: 'api::event.event.closeMine',
    },
  ],
}
