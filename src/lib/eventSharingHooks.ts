import type { CollectionAfterReadHook, Where } from 'payload'

import { categoryWhere } from './eventCategories'

export type EventSharing = Record<string, string[]>

export const ALL_COURSES = 'all'

export const shareKey = (category: string, school: string, course: string) =>
  `${category}|${school}|${course}`

// Adds the events shared into a course page to its `events` join, which
// otherwise only holds events that name the course. Only what visitors are sent
// changes; the admin keeps seeing the real join.
export const addSharedEvents: CollectionAfterReadHook = async ({ doc, req }) => {
  if (req.user || req.payloadAPI !== 'REST' || !doc?.events) return doc

  const global = await req.payload.findGlobal({ slug: 'event-sharing', req })
  const sharing = (global?.shares as EventSharing | undefined) ?? {}
  const shared: Where[] = Object.entries(sharing)
    .filter(([, targets]) => targets.includes(String(doc.id)))
    .map(([key]) => {
      const [category, school, course] = key.split('|')
      const and: Where[] = [categoryWhere(category), { school: { equals: school } }]
      if (course !== ALL_COURSES) and.push({ course: { equals: course } })
      return { and }
    })
  if (!shared.length) return doc

  const { docs } = await req.payload.find({
    collection: 'events',
    where: {
      and: [{ status: { equals: 'published' } }, { or: [{ course: { equals: doc.id } }, ...shared] }],
    },
    sort: '-date',
    limit: 12,
    depth: 1,
    req,
  })
  return { ...doc, events: { docs, hasNextPage: false } }
}
