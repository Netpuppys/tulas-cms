'use client'

import { useConfig, useListQuery } from '@payloadcms/ui'
import type { Where } from 'payload'
import React, { useEffect, useState } from 'react'

import { PLACEMENT_COURSE_OPTIONS } from '../lib/placementCourses'

const TIERS = [
  { value: 'tier-1', label: 'Tier 1' },
  { value: 'tier-2', label: 'Tier 2' },
  { value: 'popular', label: 'Popular' },
  { value: 'normal', label: 'Normal' },
]

// Until a course is picked only the cards are shown; searching or using the
// Filters panel still brings the table up.
const HIDE_TABLE = `
.collection-list--placements .collection-list__tables,
.collection-list--placements .page-controls { display: none; }
`

const styles = {
  wrap: { marginBottom: 24 },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12 },
  card: { textAlign: 'left', padding: 16, borderRadius: 8, cursor: 'pointer', color: 'var(--theme-text)', background: 'var(--theme-elevation-50)', border: '1px solid var(--theme-elevation-150)' },
  active: { background: 'var(--theme-elevation-150)', border: '1px solid var(--theme-text)' },
  name: { display: 'block', fontWeight: 600, fontSize: 14 },
  sub: { display: 'block', marginTop: 6, fontSize: 12, color: 'var(--theme-elevation-600)' },
  row: { display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  chip: { padding: '6px 14px', borderRadius: 999, cursor: 'pointer', color: 'var(--theme-text)', background: 'var(--theme-elevation-50)', border: '1px solid var(--theme-elevation-150)' },
} satisfies Record<string, React.CSSProperties>

// The filter is read back from the list query, so it survives a reload and
// stays in step with Payload's own Filters panel.
function readFilter(where: Where | undefined) {
  const clauses = (where?.or?.[0]?.and ?? (where ? [where] : [])) as Where[]
  const equals = (field: string) =>
    (clauses.find((clause) => clause[field])?.[field] as { equals?: string } | undefined)?.equals
  return { course: equals('course'), tier: equals('tier') }
}

export default function PlacementCourseFilter() {
  const { config } = useConfig()
  const { query, refineListData } = useListQuery()
  const [counts, setCounts] = useState<Record<string, number>>({})
  const apiRoute = `${config.serverURL ?? ''}${config.routes.api}`

  useEffect(() => {
    let active = true
    void Promise.all(
      PLACEMENT_COURSE_OPTIONS.map(async ({ value }) => {
        const res = await fetch(`${apiRoute}/placements/count?where[course][equals]=${value}`, {
          credentials: 'include',
        })
        return [value, res.ok ? (await res.json()).totalDocs : undefined]
      }),
    ).then((entries) => {
      if (active) setCounts(Object.fromEntries(entries))
    })
    return () => {
      active = false
    }
  }, [apiRoute])

  const { course, tier } = readFilter(query.where)

  const apply = (nextCourse: string, nextTier?: string) => {
    const and: Where[] = [{ course: { equals: nextCourse } }]
    if (nextTier) and.push({ tier: { equals: nextTier } })
    void refineListData({ where: { or: [{ and }] } })
  }

  const chip = (key: string, label: string, active: boolean, onClick: () => void) => (
    <button
      key={key}
      type="button"
      aria-pressed={active}
      onClick={onClick}
      style={{ ...styles.chip, ...(active ? styles.active : {}) }}
    >
      {label}
    </button>
  )

  return (
    <div style={styles.wrap}>
      {!query.where && !query.search && <style>{HIDE_TABLE}</style>}
      <div style={styles.grid}>
        {PLACEMENT_COURSE_OPTIONS.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            aria-pressed={course === value}
            onClick={() => apply(value)}
            style={{ ...styles.card, ...(course === value ? styles.active : {}) }}
          >
            <span style={styles.name}>{label}</span>
            <span style={styles.sub}>{counts[value] ?? '…'} placements</span>
          </button>
        ))}
      </div>
      {course && (
        <div style={styles.row}>
          {chip('all', 'All tiers', !tier, () => apply(course))}
          {TIERS.map((t) => chip(t.value, t.label, tier === t.value, () => apply(course, t.value)))}
        </div>
      )}
    </div>
  )
}
