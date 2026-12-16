import type { CollectionAfterReadHook } from 'payload'

export type EventSharing = Record<string, string[]>

// A ticked course page gets all of its school's events in the `events` join,
// which otherwise only holds events that name the course. Only what visitors
// are sent changes; the admin keeps seeing the real join.
export const addSchoolEvents: CollectionAfterReadHook = async ({ doc, req }) => {
  if (req.user || req.payloadAPI !== 'REST' || !doc?.events || !doc.department) return doc

  const global = await req.payload.findGlobal({ slug: 'event-sharing', req })
  const sharing = (global?.pages as EventSharing | undefined) ?? {}
  if (!sharing[doc.department]?.includes(String(doc.id))) return doc

  const { docs } = await req.payload.find({
    collection: 'events',
    where: { and: [{ school: { equals: doc.department } }, { status: { equals: 'published' } }] },
    sort: '-date',
    limit: 12,
    depth: 1,
    req,
  })
  return { ...doc, events: { docs, hasNextPage: false } }
}
