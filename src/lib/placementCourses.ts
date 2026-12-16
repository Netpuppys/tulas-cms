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
