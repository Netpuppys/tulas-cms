import type { Where } from 'payload'

// Shared by the Events `category` field and the filter cards on the Events list.
// tulas_rev's /events page matches these values (see AllEvent.jsx).
export const EVENT_CATEGORIES = [
  { label: 'Sports', value: 'Sports' },
  { label: 'School', value: 'School' },
  { label: 'Extra Curricular', value: 'Extra Curricular' },
  { label: 'Placements', value: 'Placement' },
  { label: 'Alumni Talk', value: 'Alumni Talk' },
  { label: 'Leaders (Fireside Chat)', value: 'Leaders (Fireside Chat)' },
  { label: 'Artist & Celebs', value: 'Artist & Celebs' },
] as const

// Events saved without a category are placed by their Event Type.
const TYPE_CATEGORY: Record<string, string> = {
  'non-academic': 'Sports',
  school: 'School',
  academic: 'Extra Curricular',
  placement: 'Placement',
}

export const categoryOf = (event: { category?: string | null; eventScope?: string }) =>
  event.category || TYPE_CATEGORY[event.eventScope ?? '']

/** The query form of categoryOf. */
export function categoryWhere(category: string): Where {
  const uncategorised: Where = { category: { exists: false } }
  const type = Object.keys(TYPE_CATEGORY).find((key) => TYPE_CATEGORY[key] === category)
  const or: Where[] = [{ category: { equals: category } }]
  if (type) or.push({ and: [uncategorised, { eventScope: { equals: type } }] })
  // The oldest events have no Event Type either; their school decides.
  if (type === 'non-academic' || type === 'school') {
    or.push({
      and: [
        uncategorised,
        { eventScope: { exists: false } },
        { school: { exists: type === 'school' } },
      ],
    })
  }
  return { or }
}
