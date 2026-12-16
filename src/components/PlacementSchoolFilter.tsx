'use client'

import { useConfig, useListQuery } from '@payloadcms/ui'
import type { Where } from 'payload'
import React, { useEffect, useState } from 'react'

import { PLACEMENT_SCHOOLS } from '../lib/placementSchools'

const TIERS = [
  { value: 'tier-1', label: 'Tier 1' },
  { value: 'tier-2', label: 'Tier 2' },
  { value: 'popular', label: 'Popular' },
  { value: 'normal', label: 'Normal' },
]

// Until a school is picked only the cards are shown; searching or using the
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
  const clauses = (where?.or?.[0]?.and ?? (where ? [where] : [])) as Record<string, any>[]
  const find = (field: string) => clauses.find((clause) => clause[field])?.[field]
  const course = find('course')
  const courses: string[] = course ? [course.in ?? course.equals].flat().join(',').split(',') : []
  return { courses, tier: find('tier')?.equals as string | undefined }
}

export default function PlacementSchoolFilter() {
  const { config } = useConfig()
  const { query, refineListData } = useListQuery()
  const [counts, setCounts] = useState<Record<string, number>>({})
  const apiRoute = `${config.serverURL ?? ''}${config.routes.api}`

  useEffect(() => {
    let active = true
    void Promise.all(
      PLACEMENT_SCHOOLS.filter((s) => s.courses.length).map(async (s) => {
        const values = s.courses.map((c) => c.value).join(',')
        const res = await fetch(`${apiRoute}/placements/count?where[course][in]=${values}`, {
          credentials: 'include',
        })
        return [s.name, res.ok ? (await res.json()).totalDocs : undefined]
      }),
    ).then((entries) => {
      if (active) setCounts(Object.fromEntries(entries))
    })
    return () => {
      active = false
    }
  }, [apiRoute])

  const { courses, tier } = readFilter(query.where)
  const school = PLACEMENT_SCHOOLS.find(
    (s) => courses.length > 0 && courses.every((v) => s.courses.some((c) => c.value === v)),
  )

  const apply = (nextCourses: string[], nextTier?: string) => {
    const and: Where[] = [{ course: { in: nextCourses } }]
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

  const allCourses = school?.courses.map((c) => c.value) ?? []

  return (
    <div style={styles.wrap}>
      {!query.where && !query.search && <style>{HIDE_TABLE}</style>}
      <div style={styles.grid}>
        {PLACEMENT_SCHOOLS.map((s) => (
          <button
            key={s.name}
            type="button"
            aria-pressed={school?.name === s.name}
            disabled={!s.courses.length}
            onClick={() => apply(s.courses.map((c) => c.value))}
            style={{
              ...styles.card,
              ...(school?.name === s.name ? styles.active : {}),
              ...(s.courses.length ? {} : { opacity: 0.5, cursor: 'default' }),
            }}
          >
            <span style={styles.name}>{s.name}</span>
            <span style={styles.sub}>
              {s.courses.length ? s.courses.map((c) => c.label).join(' · ') : 'No placement courses'}
            </span>
            <span style={styles.sub}>
              {s.courses.length ? (counts[s.name] ?? '…') : 0} placements
            </span>
          </button>
        ))}
      </div>
      {school && (
        <>
          <div style={styles.row}>
            {chip('all', 'All courses', courses.length === allCourses.length, () => apply(allCourses, tier))}
            {school.courses.map((c) =>
              chip(c.value, c.label, courses.length === 1 && courses[0] === c.value, () =>
                apply([c.value], tier),
              ),
            )}
          </div>
          <div style={styles.row}>
            {chip('all', 'All tiers', !tier, () => apply(courses))}
            {TIERS.map((t) => chip(t.value, t.label, tier === t.value, () => apply(courses, t.value)))}
          </div>
        </>
      )}
    </div>
  )
}
