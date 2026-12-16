// Shared by the Placements `course` field and the course cards in its admin list.
export const PLACEMENT_COURSE_OPTIONS = [
  { label: 'BTech CSE', value: 'btech-cse' },
  { label: 'BTech Core Branches', value: 'btech-core' },
  { label: 'BBA', value: 'bba' },
  { label: 'BCA', value: 'bca' },
  { label: 'B.Com', value: 'bcom' },
  { label: 'MBA', value: 'mba' },
  { label: 'B.Sc Agriculture', value: 'bsc-agriculture' },
  { label: 'BAJMC', value: 'bajmc' },
  { label: 'MCA', value: 'mca' },
] as const

export type CourseSharing = Record<string, string[]>

// Courses in the same group belong to the same school.
const SCHOOL_GROUPS = [
  ['mba', 'bba', 'bcom'],
  ['btech-cse', 'btech-core'],
  ['bca', 'mca'],
  ['bajmc'],
  ['bsc-agriculture'],
]

/** The other courses of this course's school. */
export const sameSchoolCourses = (course: string): string[] =>
  SCHOOL_GROUPS.find((group) => group.includes(course))?.filter((c) => c !== course) ?? []

/** Courses whose placements are also shown under `course`. */
export const sharedInto = (sharing: CourseSharing, course: string): string[] =>
  sameSchoolCourses(course).filter((source) => sharing[source]?.includes(course))

export type CoursePage = {
  id: string
  title: string
  slug: string
  navLabel?: string
  department?: string
  level?: string
  status?: string
  placementCourse?: string | null
}

const COURSE_SCHOOL: Record<string, string> = {
  mba: 'School Of Management & Commerce',
  bba: 'School Of Management & Commerce',
  bcom: 'School Of Management & Commerce',
  'btech-cse': 'School Of Engineering',
  'btech-core': 'School Of Engineering',
  bca: 'School Of Computer Applications',
  mca: 'School Of Computer Applications',
  bajmc: 'School Of Mass Comm. & Journalism',
  'bsc-agriculture': 'School Of Agriculture',
}

// Every other placement group is undergraduate.
const POSTGRADUATE = ['mba', 'mca']

// Course pages that have placements of their own, by page slug. Every other
// page is a specialisation and shows whichever course is assigned to it.
const OWN_PLACEMENTS: Record<string, string> = {
  mba: 'mba',
  bba: 'bba',
  bcom: 'bcom',
  'btech-computer-science': 'btech-cse',
  bca: 'bca',
  mca: 'mca',
  bjmc: 'bajmc',
  'bsc-agriculture': 'bsc-agriculture',
}

export const isShownOn = (page: CoursePage, sharing: CourseSharing, course: string): boolean => {
  if (page.placementCourse === course) return true
  const own = OWN_PLACEMENTS[page.slug]
  return Boolean(own && page.placementCourse === own && sharing[course]?.includes(own))
}

/**
 * Course pages of the same school and level (UG or PG) that `course` placements
 * can be shown on. A page already ticked stays listed so it can be unticked.
 */
export const assignablePages = (
  pages: CoursePage[],
  sharing: CourseSharing,
  course: string,
): CoursePage[] => {
  const level = POSTGRADUATE.includes(course) ? 'postgraduate' : 'undergraduate'
  return pages.filter(
    (page) =>
      page.status === 'published' &&
      page.department === COURSE_SCHOOL[course] &&
      !(OWN_PLACEMENTS[page.slug] === course && page.placementCourse === course) &&
      (page.level === level || isShownOn(page, sharing, course)),
  )
}

/**
 * What to save when a page is ticked or unticked. A page with placements of its
 * own keeps them and has `course` shared in; a specialisation page is simply
 * pointed at `course`.
 */
export function toggleAssignment(page: CoursePage, sharing: CourseSharing, course: string) {
  const show = !isShownOn(page, sharing, course)
  const own = OWN_PLACEMENTS[page.slug]
  if (!own || own === course) {
    return { show, sharing, placementCourse: show ? course : null }
  }
  const others = (sharing[course] ?? []).filter((c) => c !== own)
  return {
    show,
    sharing: { ...sharing, [course]: show ? [...others, own] : others },
    placementCourse: own,
  }
}
