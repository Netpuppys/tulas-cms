import type { GlobalConfig } from 'payload'

// Course pages that show all of their school's events, as
// { [school]: [course id] }. Edited from the school cards on the Events list.
export const EventSharing: GlobalConfig = {
  slug: 'event-sharing',
  access: {
    read: () => true,
    update: ({ req }) => Boolean(req.user),
  },
  admin: { hidden: true },
  fields: [{ name: 'pages', type: 'json' }],
}
