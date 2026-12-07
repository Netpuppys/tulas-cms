// @ts-nocheck
// One-off backfill for the new course "FAQs" block (Blocks.ts FaqBlock).
//
// Until that block existed, the FAQs on a course page were either cut out of
// the course's Read More copy or written by the website itself (tulas_rev
// lib/courseSeo.js getCourseFaqs), so editors couldn't see or change them
// here. This copies exactly what each live page shows into a FAQ block.
//
// Input is a JSON export made with tulas_rev's own getCourseFaqs, one entry
// per course: { id, slug, updatedAt, items: [{ question, answer }],
// readMoreId, readMoreContent }. When the FAQs came from Read More,
// readMoreContent is that copy with the FAQ part removed - the site prints the
// Read More text in full once a FAQ block exists, so leaving it in would show
// the questions twice.
//
// Safe to re-run: a course that already has a FAQ block, was edited after the
// export (updatedAt changed), or has unpublished draft changes is skipped.
//
// RUN IT WITH:  npx tsx --env-file=.env.local src/seed-course-faqs.ts <export.json> --dry-run
//               npx tsx --env-file=.env.local src/seed-course-faqs.ts <export.json>

import { readFileSync } from 'node:fs'
import { getPayload } from 'payload'
import config from './payload.config'

const DRY_RUN = process.argv.includes('--dry-run')
const FILE = process.argv.slice(2).find((a) => !a.startsWith('--'))

async function run() {
  if (!FILE) throw new Error('Pass the export JSON file path.')
  const entries = JSON.parse(readFileSync(FILE, 'utf8'))
  const payload = await getPayload({ config })

  let updated = 0
  const skipped: string[] = []

  for (const e of entries) {
    let doc
    try {
      doc = await payload.findByID({ collection: 'courses', id: e.id, depth: 0, draft: false })
    } catch {
      skipped.push(`${e.slug} - not found`)
      continue
    }
    const latest = await payload.findByID({ collection: 'courses', id: e.id, depth: 0, draft: true })

    if (doc.slug !== e.slug) {
      skipped.push(`${e.slug} - slug is now "${doc.slug}"`)
      continue
    }
    if (doc.updatedAt !== e.updatedAt) {
      skipped.push(`${e.slug} - edited since the export (re-export and run again)`)
      continue
    }
    if (latest.updatedAt !== doc.updatedAt) {
      skipped.push(`${e.slug} - has unpublished draft changes`)
      continue
    }
    const sections = doc.sections || []
    if (sections.some((s) => s.blockType === 'faq')) {
      skipped.push(`${e.slug} - already has a FAQ block`)
      continue
    }

    const faqBlock = {
      blockType: 'faq',
      items: e.items.map((i) => ({ question: i.question, answer: i.answer })),
    }
    const next = sections.map((s) =>
      e.readMoreId && s.id === e.readMoreId ? { ...s, content: e.readMoreContent } : s,
    )
    // Sits right above Read More, matching the page order.
    const at = next.findIndex((s) => s.blockType === 'readMore')
    next.splice(at < 0 ? next.length : at, 0, faqBlock)

    console.log(
      `${DRY_RUN ? '[dry-run] ' : ''}${e.slug}: ${e.items.length} FAQs${e.readMoreId ? ' (moved out of Read More)' : ''}`,
    )
    if (!DRY_RUN) {
      await payload.update({ collection: 'courses', id: doc.id, data: { sections: next } })
    }
    updated++
  }

  console.log('')
  console.log(`${DRY_RUN ? 'Would update' : 'Updated'} ${updated} of ${entries.length} courses.`)
  if (skipped.length) {
    console.log('Skipped:')
    for (const s of skipped) console.log(`  ${s}`)
  }
  process.exit(0)
}

run().catch((err) => {
  console.error(err)
  process.exit(1)
})
