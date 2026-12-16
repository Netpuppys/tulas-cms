import type { GlobalConfig } from 'payload'

// Which courses also show another course's placements, e.g. { bca: ['mca'] }
// shows every BCA placement under MCA too. Edited from the course cards on the
// Placements list, so it has no screen of its own.
export const PlacementSharing: GlobalConfig = {
  slug: 'placement-sharing',
  admin: { hidden: true },
  access: {
    read: ({ req }) => Boolean(req.user),
    update: ({ req }) => Boolean(req.user),
  },
  fields: [{ name: 'shares', type: 'json' }],
}
