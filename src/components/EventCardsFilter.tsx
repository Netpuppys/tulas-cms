'use client'

import { toast, useConfig, useListQuery } from '@payloadcms/ui'
import type { Where } from 'payload'
import React, { useEffect, useState } from 'react'

import {
  categoryOf,
  categoryWhere,
  EVENT_CATEGORIES,
  NO_CATEGORY,
} from '../lib/eventCategories'
import { ALL_COURSES, type EventSharing, shareKey } from '../lib/eventSharingHooks'
import { SCHOOL_OPTIONS } from '../lib/schools'

// Until a category is picked only the cards are shown; searching or using the
// Filters panel still brings the table up.
const HIDE_TABLE = `
.collection-list--events .collection-list__tables,
.collection-list--events .page-controls { display: none; }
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
  option: { display: 'flex', alignItems: 'center', gap: 6, width: '100%', cursor: 'pointer', fontSize: 13 },
  trail: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: 12, fontSize: 13 },
  chip: { padding: '6px 14px', borderRadius: 999, cursor: 'pointer', color: 'var(--theme-text)', background: 'var(--theme-elevation-50)', border: '1px solid var(--theme-elevation-150)' },
} satisfies Record<string, React.CSSProperties>

type CoursePage = { id: string; title: string; navLabel?: string; department?: string; level?: string }
type EventRow = { category?: string | null; eventScope?: string; school?: string; course?: (string | { id: string })[] }

// Uncategorised events that no category covers get a card of their own.
const CATEGORIES = [...EVENT_CATEGORIES, { value: NO_CATEGORY, label: 'No category' }]

const nameOf = (page: CoursePage) => page.navLabel || page.title

// The selection is read back from the list query, so it survives a reload.
function readFilter(where: Where | undefined) {
  const clauses = (where?.or?.[0]?.and ?? (where ? [where] : [])) as Where[]
  const find = (field: string) =>
    clauses.find((clause) => clause[field])?.[field] as
      | { equals?: string }
      | undefined
  // The category clause is the `or` group built by categoryWhere.
  const first = clauses.find((clause) => clause.or)?.or as Where[] | undefined
  const category = (first?.[0]?.category as { equals?: string } | undefined)?.equals
  return {
    type: first ? (category ?? NO_CATEGORY) : undefined,
    school: find('school')?.equals,
    course: find('course')?.equals,
  }
}

export default function EventCardsFilter() {
  const { config } = useConfig()
  const { query, refineListData } = useListQuery()
  const [events, setEvents] = useState<EventRow[] | null>(null)
  const [sharing, setSharing] = useState<EventSharing | null>(null)
  const [pages, setPages] = useState<CoursePage[]>([])
  const [openCard, setOpenCard] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const apiRoute = `${config.serverURL ?? ''}${config.routes.api}`

  useEffect(() => {
    const get = async (url: string) => {
      const res = await fetch(`${apiRoute}${url}`, { credentials: 'include' })
      return res.ok ? res.json() : null
    }
    const select = (fields: string[]) => fields.map((f) => `select[${f}]=true`).join('&')
    void get('/globals/event-sharing').then((json) => json && setSharing(json.shares ?? {}))
    void get(
      `/courses?where[status][equals]=published&limit=500&depth=0&sort=title&joins=false&${select(['title', 'navLabel', 'department', 'level'])}`,
    ).then((json) => setPages(json?.docs ?? []))
    void get(
      `/events?pagination=false&depth=0&draft=true&${select(['category', 'eventScope', 'school', 'course'])}`,
    ).then((json) => json && setEvents(json.docs))
  }, [apiRoute])

  const { type, school, course } = readFilter(query.where)

  const select = (nextType: string, nextSchool?: string, nextCourse?: string) => {
    setOpenCard(null)
    const and: Where[] = [categoryWhere(nextType)]
    if (nextSchool) and.push({ school: { equals: nextSchool } })
    if (nextCourse) and.push({ course: { equals: nextCourse } })
    void refineListData({ where: { or: [{ and }] } })
  }

  const count = (t: string, s?: string, c?: string) =>
    events?.filter(
      (event) =>
        categoryOf(event) === t &&
        (!s || event.school === s) &&
        (!c || event.course?.some((x) => (typeof x === 'string' ? x : x.id) === c)),
    ).length ?? '…'

  const toggle = async (key: string, page: CoursePage) => {
    const current = sharing?.[key] ?? []
    const show = !current.includes(page.id)
    const next = {
      ...sharing,
      [key]: show ? [...current, page.id] : current.filter((id) => id !== page.id),
    }
    setSaving(true)
    try {
      const res = await fetch(`${apiRoute}/globals/event-sharing`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shares: next }),
      })
      if (!res.ok) throw new Error()
      setSharing(next)
      toast.success(show ? `Now shown on ${nameOf(page)}.` : `Removed from ${nameOf(page)}.`)
    } catch {
      toast.error('Could not save. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  const card = (
    key: string,
    label: string,
    total: number | string,
    active: boolean,
    onClick: () => void,
    share?: { key: string; targets: CoursePage[] },
  ) => {
    const ticked = share?.targets.filter((page) => sharing?.[share.key]?.includes(page.id)) ?? []
    return (
      <div key={key} style={{ ...styles.card, ...(active ? styles.active : {}) }}>
        <button type="button" aria-pressed={active} onClick={onClick} style={styles.select}>
          <span style={styles.name}>{label}</span>
          <span style={styles.sub}>{total} events</span>
          {ticked.length > 0 && (
            <span style={styles.sub}>Also shown on {ticked.map(nameOf).join(', ')}</span>
          )}
        </button>
        {share && sharing && share.targets.length > 0 && (
          <div style={styles.row}>
            <button
              type="button"
              aria-expanded={openCard === key}
              onClick={() => setOpenCard(openCard === key ? null : key)}
              style={{ ...styles.chip, ...(openCard === key ? styles.active : {}) }}
            >
              Also show in…
            </button>
            {openCard === key &&
              share.targets.map((page) => (
                <label key={page.id} style={styles.option}>
                  <input
                    type="checkbox"
                    checked={Boolean(sharing[share.key]?.includes(page.id))}
                    disabled={saving}
                    onChange={() => void toggle(share.key, page)}
                  />
                  {nameOf(page)}
                </label>
              ))}
          </div>
        )}
      </div>
    )
  }

  const crumb = (label: string, onClick: () => void) => (
    <button type="button" onClick={onClick} style={styles.chip}>
      {label}
    </button>
  )

  const schoolPages = pages.filter((page) => page.department === school)
  const typeLabel = CATEGORIES.find((t) => t.value === type)?.label

  return (
    <div style={styles.wrap}>
      {!query.where && !query.search && <style>{HIDE_TABLE}</style>}

      {type && (
        <div style={styles.trail}>
          {crumb('All categories', () => void refineListData({ where: {} }))}
          {crumb(typeLabel ?? type, () => select(type))}
          {school && crumb(school, () => select(type, school))}
        </div>
      )}

      <div style={styles.grid}>
        {!type &&
          CATEGORIES.filter((t) => t.value !== NO_CATEGORY || Number(count(NO_CATEGORY)) > 0).map((t) =>
            card(t.value, t.label, count(t.value), false, () => select(t.value)),
          )}

        {type &&
          !school &&
          SCHOOL_OPTIONS.map(({ value, label }) =>
            card(value, label, count(type, value), false, () => select(type, value)),
          )}

        {type && school && (
          <>
            {card(
              ALL_COURSES,
              'All courses',
              count(type, school),
              !course,
              () => select(type, school),
              type === NO_CATEGORY ? undefined : { key: shareKey(type, school, ALL_COURSES), targets: schoolPages },
            )}
            {schoolPages.map((page) =>
              card(
                page.id,
                nameOf(page),
                count(type, school, page.id),
                course === page.id,
                () => select(type, school, page.id),
                type === NO_CATEGORY
                  ? undefined
                  : {
                      key: shareKey(type, school, page.id),
                      // Same school and same level (UG/PG), never the course itself.
                      targets: schoolPages.filter((p) => p.id !== page.id && p.level === page.level),
                    },
              ),
            )}
          </>
        )}
      </div>
    </div>
  )
}
