import { SCHOOL_OPTIONS } from './schools'

type School = (typeof SCHOOL_OPTIONS)[number]['value']

// Which school each Placements `course` value belongs to. A placement's school
// is derived from its course, so nothing extra is stored on the record.
const COURSE_SCHOOL: Record<string, { label: string; school: School }> = {
  mba: { label: 'MBA', school: 'School Of Management & Commerce' },
  bba: { label: 'BBA', school: 'School Of Management & Commerce' },
  bcom: { label: 'B.Com', school: 'School Of Management & Commerce' },
  'btech-cse': { label: 'BTech CSE', school: 'School Of Engineering' },
  'btech-core': { label: 'BTech Core Branches', school: 'School Of Engineering' },
  bca: { label: 'BCA', school: 'School Of Computer Applications' },
  mca: { label: 'MCA', school: 'School Of Computer Applications' },
  bajmc: { label: 'BAJMC', school: 'School Of Mass Comm. & Journalism' },
  'bsc-agriculture': { label: 'B.Sc Agriculture', school: 'School Of Agriculture' },
}

export const PLACEMENT_SCHOOLS = SCHOOL_OPTIONS.map(({ label, value }) => ({
  name: label,
  courses: Object.entries(COURSE_SCHOOL)
    .filter(([, course]) => course.school === value)
    .map(([slug, course]) => ({ value: slug, label: course.label })),
}))
