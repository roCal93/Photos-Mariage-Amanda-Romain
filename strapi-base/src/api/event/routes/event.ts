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
    {
      method: 'POST',
      path: '/events/:id/checkout-session',
      handler: 'api::event.event.saveCheckoutSession',
      config: { auth: false },
    },
    {
      method: 'POST',
      path: '/events/payment/fulfill',
      handler: 'api::event.event.fulfillPayment',
      config: { auth: false },
    },
  ],
}
