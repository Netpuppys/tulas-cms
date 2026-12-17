import { addSharedEvents } from '../lib/eventSharingHooks'
import type { CollectionConfig } from 'payload'
import { CourseBlocks } from './Blocks'
import { publishedOrLoggedIn } from '../access/publishedOrLoggedIn'
import { SCHOOL_OPTIONS } from '../lib/schools'
import { cleanLogoSources, resolveLogoSources } from '../lib/resolveLogoSources'

export const Courses: CollectionConfig = {
  slug: 'courses',
  access: {
    read: publishedOrLoggedIn,
  },
  // Events.course is the only relationship pointing at courses, and all it
  // needs is the name + slug. Without this, every event joined into a course
  // response (see the `events` field below) would embed whole course pages,
  // sections included.
  defaultPopulate: {
    title: true,
    slug: true,
    navLabel: true,
  },
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'level', 'department', 'slug', 'status', 'updatedAt'],
    group: 'Course Pages',
    components: {
      beforeListTable: ['/components/CourseSchoolBrowser#default'],
    },
  },
  versions: {
    drafts: true,
  },
  fields: [
    { name: 'title', type: 'text', required: true, label: 'Course title (e.g. "BBA Business Analytics")' },
    { name: 'slug', type: 'text', required: true, unique: true, admin: { description: 'URL path, e.g. bba-business-analytics — hyphens, not slashes.' } },
    {
      name: 'meta',
      type: 'group',
      label: 'SEO',
      fields: [
        {
          name: 'title',
          type: 'text',
          label: 'SEO title',
          admin: {
            description: 'Shown exactly as typed as the page title in browser tabs and Google results — include the brand yourself, e.g. "... | Tulas University" (aim for under 60 characters). If left empty, the hero title is used and " | Tulas University" is added automatically.',
          },
        },
        {
          name: 'description',
          type: 'textarea',
          label: 'SEO description',
          admin: {
            description: 'Snippet shown under the title in Google results (aim for 150–160 characters). Falls back to the hero description if left empty.',
          },
        },
        {
          // Every course page emits a schema.org "Course" JSON-LD script
          // built from these fields (with fallbacks), so editors never have
          // to hand-write the script for the common case.
          name: 'schema',
          type: 'group',
          label: 'Structured data (Google "Course" schema)',
          admin: {
            description: 'Added to the page automatically as a <script type="application/ld+json">. Leave everything empty to use the defaults.',
          },
          fields: [
            {
              name: 'name',
              type: 'text',
              label: 'Course full name',
              admin: {
                description: 'e.g. "Bachelor of Journalism and Mass Communication (BJMC)". Falls back to the course title.',
              },
            },
            {
              name: 'description',
              type: 'textarea',
              label: 'Course description',
              admin: {
                description: 'Plain-text summary of the programme. Falls back to the SEO description, then the hero description.',
              },
            },
            {
              name: 'custom',
              type: 'json',
              label: 'Custom JSON-LD (advanced)',
              admin: {
                description: 'Optional. Paste only the JSON object — without the <script> tags. When filled, it replaces the auto-generated schema entirely.',
              },
            },
          ],
        },
      ],
    },
    { name: 'program', type: 'text', admin: { description: 'e.g. "BBA", "BTech", "MBA"' } },
    { name: 'school', type: 'text', admin: { description: 'e.g. "School of Management"' } },
    {
      // Links this course page to one of the 9 placement buckets in the
      // Placements collection, so its own page can show that bucket's
      // student cards (same cards as the /placement-highlights page's
      // per-course section) instead of an editor re-entering them here.
      // Left empty, no placement section shows on this course's page - not
      // every course maps to one of the 9 broad buckets (see the comment
      // atop Placements.ts).
      //
      // IMPORTANT: these option values must stay in sync with the `course`
      // field's options in Placements.ts - they're intentionally the same
      // list, just optional here.
      name: 'placementCourse',
      type: 'select',
      label: 'Placements section (optional)',
      options: [
        { label: 'BTech CSE', value: 'btech-cse' },
        { label: 'BTech Core Branches', value: 'btech-core' },
        { label: 'BBA', value: 'bba' },
        { label: 'BCA', value: 'bca' },
        { label: 'B.Com', value: 'bcom' },
        { label: 'MBA', value: 'mba' },
        { label: 'B.Sc Agriculture', value: 'bsc-agriculture' },
        { label: 'BAJMC', value: 'bajmc' },
        { label: 'MCA', value: 'mca' },
      ],
      admin: {
        description:
          'Which Placements course bucket this page should show a "Placement Highlights" section for. Leave empty to hide that section on this page.',
      },
    },
    {
      name: 'status',
      type: 'select',
      defaultValue: 'draft',
      options: [
        { label: 'Draft', value: 'draft' },
        { label: 'Published', value: 'published' },
      ],
    },
    // --- Nav grouping fields ---
    // The header's "Programmes" mega menu is built directly from published
    // Courses records (level -> department -> courses) instead of the old
    // hand-maintained src/lib/data/header.js array, so creating/publishing
    // or unpublishing/deleting a course here now actually changes the nav.
    // `level` and `department` are required so nothing silently vanishes
    // from the menu — a course without both simply won't be groupable, and
    // Payload will prompt for them the next time this doc is saved.
    {
      name: 'level',
      type: 'select',
      required: true,
      label: 'Nav Level',
      options: [
        { label: 'Undergraduate', value: 'undergraduate' },
        { label: 'Postgraduate', value: 'postgraduate' },
        { label: 'Diploma', value: 'diploma' },
      ],
      admin: {
        description: 'Which tab (Undergraduate / Postgraduate / Diploma) this course appears under in the header menu.',
      },
    },
    {
      name: 'department',
      type: 'select',
      required: true,
      label: 'Nav Department',
      options: [...SCHOOL_OPTIONS],
      admin: {
        description: 'Which department column this course is grouped under in the header menu. This is a display/UX grouping only — it does not need to match the "school" field above exactly.',
      },
    },
    {
      name: 'navLabel',
      type: 'text',
      label: 'Nav Label',
      admin: {
        description: 'Short label shown in the header menu, e.g. "B.Tech CSE". Falls back to the Course title above if left empty.',
      },
    },
    {
      name: 'showInNav',
      type: 'checkbox',
      defaultValue: true,
      index: true, // filtered together with status on every nav-menu request
      label: 'Show in header menu',
      admin: {
        description: 'Turn off to publish this course page without listing it in the header "Programmes" menu (e.g. a duplicate or legacy entry).',
      },
    },
    {
      name: 'navOrder',
      type: 'number',
      defaultValue: 0,
      label: 'Nav Order',
      admin: {
        description: 'Controls ordering within its department in the header menu — lower numbers first. Courses with the same number fall back to alphabetical.',
      },
    },
    {
      name: 'sections',
      type: 'blocks',
      label: 'Page sections',
      minRows: 1,
      blocks: CourseBlocks,
    },
    {
      // Delivers this course's events inside the course response itself, so
      // tulas_rev's course page needs no separate /api/events calls. Only
      // events with this course picked in Events.course match - a School
      // alone doesn't. Newest first; the frontend splits upcoming from past.
      name: 'events',
      type: 'join',
      collection: 'events',
      on: 'course',
      where: { status: { equals: 'published' } },
      defaultSort: '-date',
      defaultLimit: 12,
      // The default of 1 would leave each event's image as a bare id.
      maxDepth: 2,
      admin: {
        allowCreate: false,
        description: 'Published events tagged with this course. Add or remove them from the Events collection.',
      },
    },
  ],
  hooks: {
    // Logo sections set to "Same as another course" - see resolveLogoSources.ts.
    beforeChange: [cleanLogoSources],
    afterRead: [resolveLogoSources, addSharedEvents],
    beforeValidate: [
      ({ data }) => {
        if (data?.slug && typeof data.slug === 'string' && data.slug.includes('/')) {
          data.slug = data.slug.replace(/\//g, '-')
        }
        return data
      },
    ],
    // No beforeChange hook for the fee-table block anymore - its
    // `htmlContent` field is filled in entirely client-side (see
    // FeeHtmlPickerField.tsx) before the form is ever submitted, so it
    // saves to MongoDB as plain field data like everything else on this
    // page. Nothing server-side needs to read a file back from anywhere.
  },
}