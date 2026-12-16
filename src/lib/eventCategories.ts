import type { Where } from 'payload'

// Shared by the Events `category` field and the filter cards on the Events list.
// tulas_rev's /events page matches these values (see AllEvent.jsx).
export const EVENT_CATEGORIES = [
  { label: 'Sports', value: 'Sports' },
  { label: 'Extra Curricular', value: 'Extra Curricular' },
  { label: 'Placements', value: 'Placement' },
  { label: 'Alumni Talk', value: 'Alumni Talk' },
  { label: 'Leaders (Fireside Chat)', value: 'Leaders (Fireside Chat)' },
  { label: 'Artist & Celebs', value: 'Artist & Celebs' },
] as const

// Events saved without a category are placed by their Event Type.
const TYPE_CATEGORY: Record<string, string> = {
  'non-academic': 'Sports',
  academic: 'Extra Curricular',
  placement: 'Placement',
}

// School events have no matching category.
export const NO_CATEGORY = 'none'

export const categoryOf = (event: { category?: string | null; eventScope?: string }) =>
  event.category || TYPE_CATEGORY[event.eventScope ?? ''] || NO_CATEGORY

/** The query form of categoryOf. */
export function categoryWhere(category: string): Where {
  const uncategorised: Where = { category: { exists: false } }
  if (category === NO_CATEGORY) {
    return { or: [{ and: [uncategorised, { eventScope: { equals: 'school' } }] }] }
  }
  const type = Object.keys(TYPE_CATEGORY).find((key) => TYPE_CATEGORY[key] === category)
  const or: Where[] = [{ category: { equals: category } }]
  if (type) or.push({ and: [uncategorised, { eventScope: { equals: type } }] })
  // The oldest events have no Event Type either; without a school they are Sports.
  if (type === 'non-academic') {
    or.push({ and: [uncategorised, { eventScope: { exists: false } }, { school: { exists: false } }] })
  }
  return { or }
}
