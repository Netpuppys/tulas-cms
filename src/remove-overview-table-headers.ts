// @ts-nocheck
// One-off cleanup for the Courses collection's "overview" block: its table
// used to store hand-typed column titles (`table.headers`) per course, which
// drifted ("Course | Duration | Eligibility" on some, "S.NO | COURSE | ..."
// with an extra column on others). The website now always shows the fixed
// titles Courses | Duration | Eligibility, so the field was removed from the
// schema and this script deletes the leftover values. Only `table.headers`
// inside overview blocks is touched; rows and every other field stay as is.
// Safe to re-run.
//
// RUN IT WITH:  npx tsx src/remove-overview-table-headers.ts

import 'dotenv/config'
import { getPayload } from 'payload'
import config from './payload.config'

const HAS_HEADERS = {
  sections: { $elemMatch: { blockType: 'overview', 'table.headers': { $exists: true } } },
}

async function run() {
  const payload = await getPayload({ config })
  // The raw MongoDB collection: going through the Mongoose model would drop
  // the update (`headers` is no longer in the schema) and bump updatedAt.
  const Courses = payload.db.collections.courses.collection

  const before = await Courses.find(HAS_HEADERS, { projection: { slug: 1 } }).toArray()
  console.log(`Courses with old table headers: ${before.length}`)
  for (const doc of before) console.log(`  - ${doc.slug}`)

  const result = await Courses.updateMany(
    HAS_HEADERS,
    { $unset: { 'sections.$[s].table.headers': '' } },
    { arrayFilters: [{ 's.blockType': 'overview' }] },
  )
  console.log(`Updated ${result.modifiedCount} course(s).`)

  const after = await Courses.countDocuments(HAS_HEADERS)
  console.log(`Courses still with old table headers: ${after}`)
  process.exit(after === 0 ? 0 : 1)
}

run().catch((err) => {
  console.error(err)
  process.exit(1)
})
