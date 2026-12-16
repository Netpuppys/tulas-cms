import type { CollectionConfig, SelectFieldSingleValidation } from 'payload'
import { select } from 'payload/shared'
import { SCHOOL_OPTIONS } from '../lib/schools'
import { IMAGE_UPLOAD_HINT } from '../lib/uploadRules'

// Event Type values. School, Extra Curricular ('academic') and Placement events
// are scoped to a school (and optionally some of its courses); Sports
// ('non-academic') events are campus-wide. Stored values keep their old names.
export const EVENT_SCOPE = {
  nonAcademic: 'non-academic',
  school: 'school',
  academic: 'academic',
  placement: 'placement',
} as const

type ScopeData = { eventScope?: string; school?: unknown; course?: unknown }

const isSchoolScoped = (data?: ScopeData) =>
  data?.eventScope === EVENT_SCOPE.school ||
  data?.eventScope === EVENT_SCOPE.academic ||
  data?.eventScope === EVENT_SCOPE.placement

// Events saved before Event Type was stored only have school/course to go by.
const legacyScope = (data?: ScopeData) =>
  data?.school || (Array.isArray(data?.course) && data.course.length > 0)
    ? EVENT_SCOPE.school
    : EVENT_SCOPE.nonAcademic

const validateSchool: SelectFieldSingleValidation = (value, options) => {
  if (!value && isSchoolScoped(options.siblingData as ScopeData)) {
    return 'Pick a school, or set Event Type to Sports.'
  }
  return select(value, options)
}

export const Events: CollectionConfig = {
  slug: 'events',
  labels: { singular: 'Event', plural: 'Events' },
  access: {
    read: () => true,
  },
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'date', 'eventScope', 'category', 'status'],
    group: 'Events',
    // School cards above the list - pick one to see its events.
    components: {
      beforeListTable: ['/components/EventSchoolFilter#default'],
    },
    description:
      'Shown on the homepage "Upcoming Events" section (soonest 4) and the full /events page (all upcoming events).',
  },
  versions: {
    drafts: true,
  },
  fields: [
    { name: 'title', type: 'text', required: true },
    { name: 'description', type: 'textarea', admin: { description: 'Short summary shown on the /events card. Optional.' } },
    {
      name: 'date',
      type: 'date',
      label: 'Start Date',
      required: true,
      index: true,
      admin: { date: { pickerAppearance: 'dayOnly' } },
    },
    {
      name: 'endDate',
      type: 'date',
      label: 'End Date',
      admin: {
        date: { pickerAppearance: 'dayOnly' },
        description: 'Only needed if the event spans more than one day. Leave empty for single-day events.',
      },
      validate: (value: Date | null | undefined, { siblingData }: { siblingData: { date?: string } }) => {
        if (value && siblingData?.date && new Date(value) < new Date(siblingData.date)) {
          return 'End date must be on or after the start date.'
        }
        return true
      },
    },
    { name: 'timeline', type: 'text', admin: { description: 'e.g. "10:00 AM – 6:00 PM". Optional.' } },
    { name: 'location', type: 'text', admin: { description: 'e.g. "Innovation Hub, Block C". Optional.' } },
    {
      // Drives the filters on tulas_rev's /events page, which matches these
      // values (see AllEvent.jsx).
      name: 'category',
      type: 'select',
      options: [
        { label: 'Sports', value: 'Sports' },
        { label: 'Extra Curricular', value: 'Extra Curricular' },
        { label: 'Placements', value: 'Placement' },
        { label: 'Alumni Talk', value: 'Alumni Talk' },
        { label: 'Leaders (Fireside Chat)', value: 'Leaders (Fireside Chat)' },
        { label: 'Artist & Celebs', value: 'Artist & Celebs' },
      ],
      admin: { description: 'Which filter on the /events page shows this event. Optional.' },
      // Some older events store '', which a select rejects on save.
      hooks: {
        beforeValidate: [({ value }) => (value === '' ? null : value)],
        afterRead: [({ value }) => (value === '' ? null : value)],
      },
    },
    {
      // Stored (not derived) because School and Academic events carry the
      // same school/course data and only this field tells them apart.
      // tulas_rev's /events page filters on it.
      name: 'eventScope',
      type: 'radio',
      label: 'Event Type',
      defaultValue: EVENT_SCOPE.nonAcademic,
      options: [
        { label: 'Sports', value: EVENT_SCOPE.nonAcademic },
        { label: 'School', value: EVENT_SCOPE.school },
        { label: 'Extra Curricular', value: EVENT_SCOPE.academic },
        { label: 'Placement', value: EVENT_SCOPE.placement },
      ],
      admin: {
        layout: 'horizontal',
        description:
          'Sports is campus-wide. School, Extra Curricular and Placement scope it to a school, or to specific courses in that school.',
      },
      hooks: {
        afterRead: [({ value, siblingData }) => value || legacyScope(siblingData)],
        beforeValidate: [
          // Only on an explicit Non-Academic: a partial update that leaves
          // Event Type out mustn't wipe the school/courses.
          ({ siblingData }) => {
            if (siblingData?.eventScope === EVENT_SCOPE.nonAcademic) {
              siblingData.school = null
              siblingData.course = []
            }
          },
        ],
      },
    },
    {
      name: 'school',
      type: 'select',
      label: 'School',
      options: [...SCHOOL_OPTIONS],
      validate: validateSchool,
      admin: {
        condition: (_, siblingData) => isSchoolScoped(siblingData),
        description: 'Scopes this event to every course in this school, or pick specific courses below to narrow it down further.',
      },
    },
    {
      name: 'course',
      type: 'relationship',
      relationTo: 'courses',
      hasMany: true,
      label: 'Courses',
      filterOptions: ({ siblingData }) => {
        const school = (siblingData as { school?: string } | undefined)?.school
        return school ? { department: { equals: school } } : true
      },
      admin: {
        condition: (_, siblingData) => isSchoolScoped(siblingData) && Boolean(siblingData?.school),
        description:
          'Select one or more specific courses, e.g. only "BBA Business Analytics" instead of the whole School. Leave empty to apply to every course in the School above.',
      },
    },
    {
      name: 'imageUrl',
      type: 'text',
      label: 'Image URL',
      admin: { description: 'Takes priority over the upload field below.' },
    },
    {
      name: 'image',
      type: 'upload',
      relationTo: 'media',
      label: 'Image upload',
      admin: { description: `Only used if the Image URL above is empty. ${IMAGE_UPLOAD_HINT}` },
    },
    {
      name: 'link',
      type: 'text',
      label: 'Link URL',
      admin: {
        description:
          "Registration or details link — shows an arrow on the event card that opens this URL. Leave empty to hide the arrow; the card then isn't clickable.",
      },
    },
    {
      name: 'status',
      type: 'select',
      defaultValue: 'draft',
      index: true,
      options: [
        { label: 'Draft', value: 'draft' },
        { label: 'Published', value: 'published' },
      ],
    },
  ],
}
