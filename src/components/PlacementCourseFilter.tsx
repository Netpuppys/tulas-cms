'use client'

import { toast, useConfig, useListQuery } from '@payloadcms/ui'
import type { Where } from 'payload'
import React, { useEffect, useState } from 'react'

import {
  type CourseSharing,
  PLACEMENT_COURSE_OPTIONS,
  sameSchoolCourses,
  sharedInto,
} from '../lib/placementCourses'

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
  card: { padding: 16, borderRadius: 8, background: 'var(--theme-elevation-50)', border: '1px solid var(--theme-elevation-150)' },
  active: { background: 'var(--theme-elevation-150)', border: '1px solid var(--theme-text)' },
  select: { display: 'block', width: '100%', padding: 0, border: 0, background: 'none', textAlign: 'left', cursor: 'pointer', color: 'var(--theme-text)' },
  name: { display: 'block', fontWeight: 600, fontSize: 14 },
  sub: { display: 'block', marginTop: 6, fontSize: 12, color: 'var(--theme-elevation-600)' },
  row: { display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  option: { display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' },
  chip: { padding: '6px 14px', borderRadius: 999, cursor: 'pointer', color: 'var(--theme-text)', background: 'var(--theme-elevation-50)', border: '1px solid var(--theme-elevation-150)' },
} satisfies Record<string, React.CSSProperties>

// The filter is read back from the list query, so it survives a reload and
// stays in step with Payload's own Filters panel.
function readFilter(where: Where | undefined) {
  const clauses = (where?.or?.[0]?.and ?? (where ? [where] : [])) as Where[]
  const find = (field: string) =>
    clauses.find((clause) => clause[field])?.[field] as
      | { equals?: string; in?: string | string[] }
      | undefined
  // The card's own course comes first, followed by any shared into it.
  const course = find('course')
  const first = [course?.in ?? course?.equals].flat()[0]?.split(',')[0]
  return { course: first, tier: find('tier')?.equals }
}

const courseLabel = (value: string) =>
  PLACEMENT_COURSE_OPTIONS.find((c) => c.value === value)?.label ?? value

export default function PlacementCourseFilter() {
  const { config } = useConfig()
  const { query, refineListData } = useListQuery()
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [sharing, setSharing] = useState<CourseSharing>({})
  const [openCard, setOpenCard] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const apiRoute = `${config.serverURL ?? ''}${config.routes.api}`

  useEffect(() => {
    void fetch(`${apiRoute}/globals/placement-sharing`, { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => setSharing(json?.shares ?? {}))
  }, [apiRoute])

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

  const apply = (nextCourse: string, nextTier?: string, shares: CourseSharing = sharing) => {
    const and: Where[] = [{ course: { in: [nextCourse, ...sharedInto(shares, nextCourse)] } }]
    if (nextTier) and.push({ tier: { equals: nextTier } })
    void refineListData({ where: { or: [{ and }] } })
  }

  const toggleShare = async (source: string, target: string) => {
    const current = sharing[source] ?? []
    const next = {
      ...sharing,
      [source]: current.includes(target) ? current.filter((c) => c !== target) : [...current, target],
    }
    setSaving(true)
    const res = await fetch(`${apiRoute}/globals/placement-sharing`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ shares: next }),
    }).catch(() => null)
    setSaving(false)
    if (!res?.ok) {
      toast.error('Could not save. Please try again.')
      return
    }
    setSharing(next)
    if (course === target) apply(course, tier, next)
    const verb = next[source].includes(target) ? 'now also show' : 'no longer show'
    toast.success(`${courseLabel(source)} placements ${verb} in ${courseLabel(target)}.`)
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
        {PLACEMENT_COURSE_OPTIONS.map(({ value, label }) => {
          const others = sameSchoolCourses(value)
          const shownIn = others.filter((c) => sharing[value]?.includes(c))
          const incoming = sharedInto(sharing, value)
          const total = [value, ...incoming].reduce((sum, c) => sum + (counts[c] ?? 0), 0)
          return (
            <div key={value} style={{ ...styles.card, ...(course === value ? styles.active : {}) }}>
              <button
                type="button"
                aria-pressed={course === value}
                onClick={() => apply(value)}
                style={styles.select}
              >
                <span style={styles.name}>{label}</span>
                <span style={styles.sub}>
                  {counts[value] === undefined ? '…' : total} placements
                  {incoming.length > 0 && ` (includes ${incoming.map(courseLabel).join(', ')})`}
                </span>
                {shownIn.length > 0 && (
                  <span style={styles.sub}>Also shown in {shownIn.map(courseLabel).join(', ')}</span>
                )}
              </button>
              {others.length > 0 && (
                <div style={styles.row}>
                  {chip('toggle', 'Also show in…', openCard === value, () =>
                    setOpenCard(openCard === value ? null : value),
                  )}
                  {openCard === value &&
                    others.map((target) => (
                      <label key={target} style={styles.option}>
                        <input
                          type="checkbox"
                          checked={shownIn.includes(target)}
                          disabled={saving}
                          onChange={() => void toggleShare(value, target)}
                        />
                        {courseLabel(target)}
                      </label>
                    ))}
                </div>
              )}
            </div>
          )
        })}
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
