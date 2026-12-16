import type { GlobalConfig } from 'payload'

// Which other course pages also show a course's events. Keys are
// "category|school|courseId" (courseId "all" = every event of that category in the
// school), values are course ids. Edited from the cards on the Events list.
export const EventSharing: GlobalConfig = {
  slug: 'event-sharing',
  access: {
    read: () => true,
    update: ({ req }) => Boolean(req.user),
  },
  admin: { hidden: true },
  fields: [{ name: 'shares', type: 'json' }],
}
