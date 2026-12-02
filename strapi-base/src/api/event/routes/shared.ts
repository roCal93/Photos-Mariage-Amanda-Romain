export default {
  routes: [
    {
      method: 'GET',
      path: '/events/share/:token',
      handler: 'api::event.shared.getShared',
      config: {
        auth: false,
      },
    },
    {
      method: 'POST',
      path: '/events/share/:token/upload',
      handler: 'api::event.shared.uploadSharedPhoto',
      config: {
        auth: false,
      },
    },
    {
      method: 'POST',
      path: '/events/share/:token/photos',
      handler: 'api::event.shared.createSharedPhotos',
      config: {
        auth: false,
      },
    },
  ],
}
