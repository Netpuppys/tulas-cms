// @ts-nocheck
// One-off cleanup for the Courses collection's "Certifications & Hands-On"
// block (blockType 'certifications'). The website no longer shows it and the
// block was removed from the schema, but courses saved earlier still hold one
// in their Page sections. Payload refuses to save a course that contains a
// block type it doesn't know, so this script deletes those leftover blocks
// from the courses and from their saved versions (drafts / history), so
// restoring an old version can't bring it back either. Every other section
// stays as is. Safe to re-run.
//
// RUN IT WITH:  npx tsx src/remove-certifications-block.ts

import dotenv from 'dotenv'
// This repo keeps its settings in .env.local (plain `dotenv/config` only
// reads .env). Loaded before the config import below reads process.env.
dotenv.config({ path: ['.env.local', '.env'] })

const { getPayload } = await import('payload')
const { default: config } = await import('./payload.config')

async function run() {
  const payload = await getPayload({ config })
  // Raw MongoDB collections: going through the Mongoose models would bump
  // updatedAt and run schema casting on a block type that no longer exists.
  const targets = [
    { name: 'courses', coll: payload.db.collections.courses.collection, path: 'sections' },
    { name: 'course versions', coll: payload.db.versions.courses.collection, path: 'version.sections' },
  ]

  let remaining = 0
  for (const { name, coll, path } of targets) {
    const filter = { [path]: { $elemMatch: { blockType: 'certifications' } } }

    const before = await coll.countDocuments(filter)
    console.log(`${name} with a Certifications block: ${before}`)

    const result = await coll.updateMany(filter, {
      $pull: { [path]: { blockType: 'certifications' } },
    })
    console.log(`  updated ${result.modifiedCount}`)

    const after = await coll.countDocuments(filter)
    console.log(`  still with a Certifications block: ${after}`)
    remaining += after
  }

  process.exit(remaining === 0 ? 0 : 1)
}

run().catch((err) => {
  console.error(err)
  process.exit(1)
})
