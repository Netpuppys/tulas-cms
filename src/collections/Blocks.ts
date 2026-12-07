import type { Block, Field, Where } from 'payload'
import { EXPERIMENTAL_TableFeature, lexicalEditor } from '@payloadcms/richtext-lexical'
import { IMAGE_UPLOAD_HINT } from '../lib/uploadRules'

/**
 * Rebuilt to match the REAL prop shapes destructured in
 * components/pages/ECEPage.jsx (the "skeleton" the dev shared).
 * Each block's fields = exactly what `data.<sectionName>` needs to be
 * for that section's sub-component. E.g. the "hero" block's fields
 * become `data.hero` when the page does <Hero data={data.hero} />.
 *
 * IMPORTANT — render pattern changed:
 * ECEPage.jsx does <Hero data={data.hero} />, i.e. ONE `data` prop,
 * not spread props. So the generic dynamic route must render each
 * section as:
 *   <Component key={section.id ?? i} data={section} />
 * NOT <Component {...section} /> like the earlier render-example.tsx
 * assumed. Update that file when you wire this in for real.
 */

// Reusable "label / title / highlight / para" header group used by
// Courses, AISection, Certifications, Careers, WhyStudy sections.
const sectionHeaderFields = (includePara = true): Field[] => [
  { name: 'label', type: 'text' },
  { name: 'title', type: 'text' },
  { name: 'highlight', type: 'text' },
  ...(includePara ? [{ name: 'para', type: 'textarea' } as Field] : []),
]

export const HeroBlock: Block = {
  slug: 'hero',
  labels: { singular: 'Hero', plural: 'Heroes' },
  fields: [
    // Previously there were two separate fields that both auto-labeled as
    // "Badge" in the admin UI (a required nested `breadcrumb.Badge` and this
    // top-level `badge`), with no way to tell them apart on screen. The
    // nested one was never read by the frontend (mapCmsCourseData.js only
    // ever reads `hero.badge`), so it was removed. This is the only real
    // badge field — it renders as the pill under the hero title.
    { name: 'badge', type: 'text', label: 'Hero Badge' },
    { name: 'title', type: 'text', required: true },
    { name: 'highlight', type: 'text' },
    { name: 'description', type: 'textarea', required: true },
    {
      name: 'image',
      type: 'text',
      label: 'Background image URL',
      admin: {
        description:
          'Full-bleed hero background photo, rendered under the existing gradient tint. Takes priority over the upload field below. Leave both empty for gradient-only (current default look).',
      },
    },
    {
      name: 'photo',
      type: 'upload',
      relationTo: 'media',
      label: 'Background image upload',
      admin: { description: `Upload a hero background photo — only used if the Background image URL above is empty. ${IMAGE_UPLOAD_HINT}` },
    },
    {
      name: 'chips',
      type: 'array',
      label: 'Quick stat chips',
      fields: [
        { name: 'strong', type: 'text', label: 'Bold prefix (optional)' },
        { name: 'label', type: 'text', required: true },
      ],
    },
    {
      name: 'buttons',
      type: 'array',
      label: 'CTA buttons',
      fields: [
        {
          name: 'variant',
          type: 'select',
          defaultValue: 'orange_anim',
          admin: { description: 'Must match a variant the Button component actually supports.' },
          options: [
            { label: 'Orange (solid)', value: 'orange' },
            { label: 'Orange (bordered)', value: 'orange_b' },
            { label: 'Orange (animated) — main CTA', value: 'orange_anim' },
            { label: 'White outline', value: 'white_outline' },
            { label: 'White outline (bold border)', value: 'white_outline_b2' },
            { label: 'White outline (animated) — secondary CTA', value: 'white_outline_anim' },
            { label: 'Black (animated)', value: 'black_anim' },
          ],
        },
        { name: 'icon', type: 'text', admin: { description: 'e.g. "IoCall" — must match an icon name the component recognizes' } },
        { name: 'label', type: 'text', required: true },
        {
          name: 'url',
          type: 'text',
          label: 'Link URL',
          admin: { description: 'e.g. "/apply-now" or "https://tulas.edu.in/contact". Leave empty for a non-functional button.' },
        },
        {
          name: 'openInNewTab',
          type: 'checkbox',
          label: 'Open in new tab',
        },
      ],
    },
  ],
}

export const OverviewBlock: Block = {
  slug: 'overview',
  labels: { singular: 'Overview', plural: 'Overviews' },
  fields: [
    {
      name: 'imageCard',
      type: 'group',
      fields: [
        { name: 'changeDesign', type: 'number', defaultValue: 3 },
        { name: 'title', type: 'text' },
        { name: 'highlight', type: 'textarea', admin: { description: 'Use line breaks for multi-line highlight text' } },
        {
          name: 'imageUrl',
          type: 'text',
          label: 'Photo URL',
          admin: { description: 'Photo shown in this card. Takes priority over the upload field below. Leave both empty and the card shows without a photo.' },
        },
        {
          name: 'image',
          type: 'upload',
          relationTo: 'media',
          admin: { description: `Optional photo upload — only used if the Photo URL above is empty. ${IMAGE_UPLOAD_HINT}` },
        },
      ],
    },
    {
      name: 'header',
      type: 'group',
      fields: sectionHeaderFields(false),
    },
    { name: 'description1', type: 'textarea' },
    { name: 'description2', type: 'textarea' },
    { name: 'quote', type: 'text' },
    {
      name: 'table',
      type: 'group',
      label: 'Courses | Duration | Eligibility',
      fields: [
        {
          name: 'rows',
          type: 'array',
          labels: { singular: 'Row', plural: 'Rows' },
          fields: [
            { name: 'program', type: 'text', label: 'Courses', required: true },
            { name: 'duration', type: 'text', label: 'Duration' },
            { name: 'eligibility', type: 'text', label: 'Eligibility' },
          ],
        },
      ],
    },
  ],
}

export const CoursesGridBlock: Block = {
  slug: 'coursesGrid',
  labels: { singular: 'Courses / Core Areas Grid', plural: 'Courses / Core Areas Grids' },
  fields: [
    { name: 'header', type: 'group', fields: sectionHeaderFields(true) },
    {
      name: 'cards',
      type: 'array',
      minRows: 1,
      fields: [
        { name: 'title', type: 'text', required: true },
        { name: 'desc', type: 'textarea' },
        { name: 'pills', type: 'text', hasMany: true },
      ],
    },
    {
      name: 'extraCard',
      type: 'group',
      label: 'Trailing highlight card',
      fields: [
        { name: 'title', type: 'textarea', admin: { description: 'Use line breaks for multi-line title' } },
        { name: 'description', type: 'textarea' },
      ],
    },
    { name: 'coreTags', type: 'text', hasMany: true, label: 'Core learning area tags' },
  ],
}

// NOTE: Likely CS/ECE-specific — probably won't apply to every course.
// Confirm with your dev whether this should be renamed to something generic for other programs.
export const AISectionBlock: Block = {
  slug: 'aiSection',
  labels: { singular: 'AI / Emerging Tech Section', plural: 'AI / Emerging Tech Sections' },
  fields: [
    {
      name: 'image',
      type: 'group',
      fields: [
        { name: 'placeholder', type: 'textarea', admin: { description: 'Multi-line placeholder text shown inside the visual block (used only if no photo URL/upload is set below)' } },
        {
          name: 'url',
          type: 'text',
          label: 'Photo URL',
          admin: { description: 'Real photo — if set, replaces the placeholder box with this image. Takes priority over the upload field below.' },
        },
        { name: 'alt', type: 'text', label: 'Photo alt text' },
        {
          name: 'photo',
          type: 'upload',
          relationTo: 'media',
          admin: { description: `Optional real photo upload — only used if the Photo URL above is empty. ${IMAGE_UPLOAD_HINT}` },
        },
      ],
    },
    { name: 'header', type: 'group', fields: sectionHeaderFields(true) },
    { name: 'tags', type: 'text', hasMany: true },
    {
      name: 'roadmap',
      type: 'array',
      fields: [
        { name: 'num', type: 'text', required: true },
        { name: 'title', type: 'text', required: true },
        { name: 'desc', type: 'textarea' },
      ],
    },
  ],
}

export const CertificationsBlock: Block = {
  slug: 'certifications',
  labels: { singular: 'Certifications & Hands-On', plural: 'Certifications & Hands-On' },
  fields: [
    { name: 'header', type: 'group', fields: sectionHeaderFields(true) },
    {
      name: 'certificationAssociations',
      type: 'array',
      fields: [
        { name: 'isMain', type: 'checkbox', label: 'Featured / main association' },
        { name: 'badge', type: 'text', admin: { condition: (_, siblingData) => Boolean(siblingData?.isMain) } },
        { name: 'name', type: 'text', required: true },
        { name: 'desc', type: 'textarea' },
      ],
    },
    {
      name: 'handsOnItems',
      type: 'text',
      hasMany: true,
      label: 'Hands-on learning list',
      admin: {
        description: 'Currently rendered as plain strings — flag with your dev if these should support icons/images later.',
      },
    },
  ],
}

// "Certifications & Projects", "Internships" and "Placements" logo sections
// on the course page. Editors only pick images - the headings and copy are
// fixed on the website (tulas_rev CourseLogoSections.jsx), and each logo's
// name comes from the image's own Alt text in Media. Images show in the
// order picked here (drag to reorder). A block with no images is hidden.
//
// Instead of picking images, a block can reuse the same section of another
// course ("Same as another course", e.g. MBA showing BBA's internship
// logos). That other course's images are filled in when the course is read
// (see src/lib/resolveLogoSources.ts), so later edits to them show up on
// every course that reuses them.
const logoBlockFields = (blockSlug: string, description: string): Field[] => [
  {
    name: 'source',
    type: 'radio',
    label: 'Logos',
    defaultValue: 'own',
    options: [
      { label: 'Pick images', value: 'own' },
      { label: 'Same as another course', value: 'course' },
    ],
    admin: { layout: 'horizontal' },
  },
  {
    name: 'sourceCourse',
    type: 'relationship',
    relationTo: 'courses',
    required: true,
    label: 'Use the logos of',
    // Only courses that have this same section, and never this course.
    filterOptions: ({ id }) => {
      const and: Where[] = [{ 'sections.blockType': { equals: blockSlug } }]
      if (id) and.push({ id: { not_equals: id } })
      return { and }
    },
    admin: {
      condition: (_, siblingData) => siblingData?.source === 'course',
      description:
        "Shows that course's logos for this section, and keeps following any changes made to them there.",
    },
  },
  {
    name: 'images',
    type: 'upload',
    relationTo: 'media',
    hasMany: true,
    required: true,
    minRows: 1,
    label: 'Images',
    // Media also holds PDFs - keep them out of the picker.
    filterOptions: { mimeType: { contains: 'image' } },
    admin: {
      condition: (_, siblingData) => siblingData?.source !== 'course',
      description: `${description} Each logo's name is taken from its Alt text in Media. ${IMAGE_UPLOAD_HINT}`,
    },
  },
]

export const CertificationLogosBlock: Block = {
  slug: 'certificationLogos',
  labels: { singular: 'Certifications & Projects (logos)', plural: 'Certifications & Projects (logos)' },
  fields: logoBlockFields(
    'certificationLogos',
    'Partner logos for the "Certifications & Projects" grid. The Alt text is also shown as the card title.',
  ),
}

export const InternshipLogosBlock: Block = {
  slug: 'internshipLogos',
  labels: { singular: 'Internships (logos)', plural: 'Internships (logos)' },
  fields: logoBlockFields('internshipLogos', 'Company logos for the "Internship" slider.'),
}

export const PlacementLogosBlock: Block = {
  slug: 'placementLogos',
  labels: { singular: 'Placements (logos)', plural: 'Placements (logos)' },
  fields: logoBlockFields('placementLogos', 'Recruiter logos for the "Placement" slider.'),
}

export const LOGO_BLOCK_SLUGS = [
  CertificationLogosBlock.slug,
  InternshipLogosBlock.slug,
  PlacementLogosBlock.slug,
]

// Each tab carries its own content directly — no more matching a separate
// "contents" entry to a tab by a hand-typed ID. Payload gives every array
// row its own internal id automatically, which is what the frontend keys
// off of now, so there's nothing for an editor to type or keep in sync.
export const ProgramDetailsBlock: Block = {
  slug: 'programDetails',
  labels: { singular: 'Program Details (Tabs)', plural: 'Program Details' },
  fields: [
    { name: 'badge', type: 'text' },
    { name: 'title', type: 'text' },
    { name: 'highlight', type: 'text' },
    {
      name: 'tabs',
      type: 'array',
      minRows: 1,
      labels: { singular: 'Tab', plural: 'Tabs' },
      fields: [
        { name: 'num', type: 'text', admin: { description: 'e.g. "01" — shown as a small badge next to the tab label.' } },
        { name: 'label', type: 'text', required: true },
        {
          name: 'type',
          type: 'select',
          required: true,
          label: 'Content type',
          options: [
            { label: 'Bullet list', value: 'bullet' },
            { label: 'Bullet list with labels', value: 'bulletWithLabels' },
            { label: 'Table', value: 'table' },
          ],
        },
        {
          name: 'bulletItems',
          type: 'text',
          hasMany: true,
          admin: { condition: (_, siblingData) => siblingData?.type === 'bullet' },
        },
        {
          name: 'labeledItems',
          type: 'array',
          admin: { condition: (_, siblingData) => siblingData?.type === 'bulletWithLabels' },
          fields: [
            { name: 'label', type: 'text', required: true },
            { name: 'text', type: 'text', required: true },
          ],
        },
        {
          name: 'tableHeaders',
          type: 'text',
          hasMany: true,
          admin: { condition: (_, siblingData) => siblingData?.type === 'table' },
        },
        {
          name: 'tableRows',
          type: 'array',
          admin: { condition: (_, siblingData) => siblingData?.type === 'table' },
          fields: [{ name: 'cells', type: 'text', hasMany: true }],
        },
      ],
    },
  ],
}

export const CareersBlock: Block = {
  slug: 'careers',
  labels: { singular: 'Careers', plural: 'Careers' },
  fields: [
    { name: 'header', type: 'group', fields: sectionHeaderFields(true) },
    {
      name: 'jobs',
      type: 'array',
      fields: [
        { name: 'title', type: 'text', required: true },
        { name: 'range', type: 'text', admin: { description: 'e.g. salary range' } },
      ],
    },
    {
      name: 'stats',
      type: 'array',
      fields: [
        { name: 'gradient', type: 'checkbox', label: 'Use accent color card style' },
        { name: 'number', type: 'text', required: true },
        { name: 'label', type: 'text', required: true },
      ],
    },
  ],
}

export const WhyStudyBlock: Block = {
  slug: 'whyStudy',
  labels: { singular: 'Why Study', plural: 'Why Study' },
  fields: [
    { name: 'header', type: 'group', fields: sectionHeaderFields(true) },
    {
      name: 'items',
      type: 'array',
      minRows: 1,
      fields: [
        { name: 'n', type: 'text', label: 'Number label (e.g. "01")' },
        { name: 'title', type: 'text', required: true },
        { name: 'desc', type: 'textarea' },
      ],
    },
  ],
}

// NOTE: Current code renders these as plain text name cards, not logo images —
// confirm with your dev whether the final version should switch to media uploads.
export const RecruitersBlock: Block = {
  slug: 'recruiters',
  labels: { singular: 'Recruiters Marquee', plural: 'Recruiters Marquees' },
  fields: [
    { name: 'title', type: 'text' },
    { name: 'highlight', type: 'text' },
    { name: 'subtitle', type: 'text' },
    { name: 'logos1', type: 'text', hasMany: true, label: 'Row 1 names' },
    { name: 'logos2', type: 'text', hasMany: true, label: 'Row 2 names' },
  ],
}

// Choose an .html file with the fee table already formatted, and its HTML
// is copied out and shown on the page exactly as-is - no re-typing, no
// re-guessing the table layout, no parsing.
//
// This does NOT use Payload's `upload` field / Media collection. It used
// to: the file was uploaded as a Media doc, then a `beforeChange` hook on
// Courses fetched it back from S3 to fill in `htmlContent`. That round trip
// through Payload's upload pipeline (file-type checks, S3, and a custom
// concurrency guard meant for image bursts) was the actual cause of a
// browser freeze editors hit when choosing an HTML file. None of that
// machinery is needed here - we only ever want the file's TEXT, not a
// stored asset - so the custom field below reads it directly in the
// browser (FileReader) and writes straight into this ordinary textarea
// field, which saves to MongoDB exactly like any other field on this page
// the moment the course document is saved. See
// src/components/FeeHtmlPickerField.tsx.
export const FeeTableBlock: Block = {
  slug: 'feeTable',
  labels: { singular: 'Fee Table (from HTML file)', plural: 'Fee Tables (from HTML file)' },
  fields: [
    { name: 'title', type: 'text', label: 'Section title', defaultValue: 'Fee Structure' },
    {
      name: 'htmlContent',
      type: 'textarea',
      label: 'Extracted HTML',
      admin: {
        components: {
          Field: '/components/FeeHtmlPickerField#default',
        },
        description: 'Choose an .html file above - do not edit the box directly.',
      },
    },
  ],
}

// "Eligibility Criteria" card on the course page. It sits in the sidebar
// next to the fee table (or on its own, centred, if the course has no fee
// table block). The content is rich text, so editors can use bullet lists,
// bold text, links, etc. instead of a fixed list of strings.
export const EligibilityBlock: Block = {
  slug: 'eligibility',
  labels: { singular: 'Eligibility', plural: 'Eligibility' },
  fields: [
    {
      name: 'title',
      type: 'text',
      required: true,
      defaultValue: 'Eligibility Criteria',
    },
    {
      name: 'content',
      type: 'richText',
      required: true,
      admin: {
        description:
          "Eligibility requirements for this course. Use a bullet list for one criterion per line. Type '/' for lists, headings, etc.",
      },
    },
  ],
}

// "Where <Course> Takes Us" section on the course page, shown right after
// the Careers section: a heading plus freely formatted rich text about where
// the course leads (career paths, higher studies, industries, etc.).
export const WhereCourseTakesBlock: Block = {
  slug: 'whereCourseTakes',
  labels: { singular: 'Where This Course Takes Us', plural: 'Where This Course Takes Us' },
  fields: [
    {
      name: 'title',
      type: 'text',
      required: true,
      admin: {
        description: 'Section heading, e.g. "Where B.Tech CSE Takes Us".',
      },
    },
    {
      name: 'content',
      type: 'richText',
      required: true,
      admin: {
        description: "Type '/' for headings, bullet lists, etc.",
      },
    },
  ],
}

// SEO "Read More" card shown at the very bottom of the course page. Mirrors
// the homepage's last section (the "Best University in Dehradun" card): a
// title plus freely formatted rich text that stays collapsed behind a
// "Read More" button. The copy is always in the HTML, so crawlers see it all.
export const ReadMoreBlock: Block = {
  slug: 'readMore',
  labels: { singular: 'Read More', plural: 'Read More' },
  fields: [
    { name: 'title', type: 'text', required: true },
    {
      name: 'content',
      type: 'richText',
      required: true,
      // Same table support as BlogPosts.body: tables can be inserted via '/'
      // or pasted from Word/Docs/web pages with rows & columns intact.
      editor: lexicalEditor({
        features: ({ defaultFeatures }) => [...defaultFeatures, EXPERIMENTAL_TableFeature()],
      }),
      admin: {
        description:
          "Long-form content. Only the start shows until a visitor clicks \"Read More\". Type '/' for headings, lists, tables, etc. Tables can also be pasted directly.",
      },
    },
  ],
}

// "Frequently Asked Questions" section on the course page (also the page's
// FAQPage schema for Google). When this block is present the website shows
// exactly these questions; without it, the site falls back to FAQs found in
// the Read More copy or to auto-written ones (tulas_rev lib/courseSeo.js).
export const FaqBlock: Block = {
  slug: 'faq',
  labels: { singular: 'FAQs', plural: 'FAQs' },
  fields: [
    {
      name: 'items',
      type: 'array',
      label: 'Questions',
      minRows: 1,
      labels: { singular: 'Question', plural: 'Questions' },
      admin: { initCollapsed: true },
      fields: [
        { name: 'question', type: 'text', required: true },
        {
          name: 'answer',
          type: 'richText',
          required: true,
          admin: { description: "Type '/' for bullet lists, links, etc." },
        },
      ],
    },
  ],
}

export const CourseBlocks: Block[] = [
  HeroBlock,
  OverviewBlock,
  CoursesGridBlock,
  AISectionBlock,
  CertificationsBlock,
  CertificationLogosBlock,
  InternshipLogosBlock,
  PlacementLogosBlock,
  ProgramDetailsBlock,
  FeeTableBlock,
  EligibilityBlock,
  CareersBlock,
  WhereCourseTakesBlock,
  WhyStudyBlock,
  RecruitersBlock,
  FaqBlock,
  ReadMoreBlock,
]