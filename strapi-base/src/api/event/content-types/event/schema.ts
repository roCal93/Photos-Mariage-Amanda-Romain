export default {
  kind: 'collectionType',
  collectionName: 'events',
  info: {
    singularName: 'event',
    pluralName: 'events',
    displayName: 'Event',
    description: 'Private photo-sharing event managed by an organizer',
  },
  options: {
    draftAndPublish: false,
  },
  attributes: {
    title: {
      type: 'string',
      required: true,
    },
    shareToken: {
      type: 'string',
      required: true,
      unique: true,
      private: true,
    },
    status: {
      type: 'enumeration',
      enum: ['draft', 'active', 'closed'],
      default: 'draft',
      required: true,
    },
    expiresAt: {
      type: 'datetime',
    },
    billingStatus: {
      type: 'enumeration',
      enum: ['unpaid', 'paid', 'refunded'],
      default: 'unpaid',
      required: true,
    },
    stripeCheckoutSessionId: {
      type: 'string',
      private: true,
    },
    stripePaymentIntentId: {
      type: 'string',
      private: true,
    },
    paidAt: {
      type: 'datetime',
    },
    storageLimitBytes: {
      type: 'biginteger',
      default: '10737418240',
      required: true,
    },
    owner: {
      type: 'relation',
      relation: 'manyToOne',
      target: 'plugin::users-permissions.user',
      required: true,
    },
    photos: {
      type: 'relation',
      relation: 'oneToMany',
      target: 'api::photo.photo',
      mappedBy: 'event',
    },
  },
}
