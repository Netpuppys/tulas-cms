'use client'

import { toast, useConfig, useListQuery } from '@payloadcms/ui'
import type { Where } from 'payload'
import React, { useEffect, useState } from 'react'

import type { EventSharing } from '../lib/eventSharingHooks'
import { SCHOOL_OPTIONS } from '../lib/schools'

type CoursePage = { id: string; title: string; navLabel?: string; department?: string }

// Sports events are campus-wide, so their card has no school and no ticks.
const SPORTS = 'sports'
const CARDS = [...SCHOOL_OPTIONS, { label: 'Sports (campus-wide)', value: SPORTS }]

// Until a card is picked only the cards are shown; searching or using the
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
  chip: { padding: '6px 14px', borderRadius: 999, cursor: 'pointer', color: 'var(--theme-text)', background: 'var(--theme-elevation-50)', border: '1px solid var(--theme-elevation-150)' },
} satisfies Record<string, React.CSSProperties>

const clauseFor = (card: string): Where =>
  card === SPORTS ? { school: { exists: false } } : { school: { equals: card } }

// Read back from the list query, so it survives a reload.
function readFilter(where: Where | undefined) {
  const clauses = (where?.or?.[0]?.and ?? (where ? [where] : [])) as Where[]
  const school = clauses.find((clause) => clause.school)?.school as
    | { equals?: string; exists?: boolean | string }
    | undefined
  if (school?.exists !== undefined) return SPORTS
  return school?.equals
}

export default function EventSchoolFilter() {
  const { config } = useConfig()
  const { query, refineListData } = useListQuery()
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [sharing, setSharing] = useState<EventSharing | null>(null)
  const [pages, setPages] = useState<CoursePage[]>([])
  const [openCard, setOpenCard] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const apiRoute = `${config.serverURL ?? ''}${config.routes.api}`

  useEffect(() => {
    void fetch(`${apiRoute}/globals/event-sharing`, { credentials: 'include' }).then(async (res) => {
      if (res.ok) setSharing((await res.json()).pages ?? {})
    })
    const select = ['title', 'navLabel', 'department'].map((f) => `select[${f}]=true`).join('&')
    void fetch(
      `${apiRoute}/courses?where[status][equals]=published&limit=500&depth=0&sort=title&joins=false&${select}`,
      { credentials: 'include' },
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => setPages(json?.docs ?? []))
  }, [apiRoute])

  useEffect(() => {
    let active = true
    void Promise.all(
      CARDS.map(async ({ value }) => {
        const filter =
          value === SPORTS
            ? 'where[school][exists]=false'
            : `where[school][equals]=${encodeURIComponent(value)}`
        const res = await fetch(`${apiRoute}/events/count?${filter}`, { credentials: 'include' })
        return [value, res.ok ? (await res.json()).totalDocs : undefined]
      }),
    ).then((entries) => {
      if (active) setCounts(Object.fromEntries(entries))
    })
    return () => {
      active = false
    }
  }, [apiRoute])

  const selected = readFilter(query.where)

  const togglePage = async (school: string, page: CoursePage) => {
    const current = sharing?.[school] ?? []
    const show = !current.includes(page.id)
    const next = {
      ...sharing,
      [school]: show ? [...current, page.id] : current.filter((id) => id !== page.id),
    }
    setSaving(true)
    try {
      const res = await fetch(`${apiRoute}/globals/event-sharing`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pages: next }),
      })
      if (!res.ok) throw new Error()
      setSharing(next)
      toast.success(`${school} events ${show ? 'now show' : 'no longer show'} on ${page.title}.`)
    } catch {
      toast.error('Could not save. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div style={styles.wrap}>
      {!query.where && !query.search && <style>{HIDE_TABLE}</style>}
      <div style={styles.grid}>
        {CARDS.map(({ value, label }) => {
          const others = pages.filter((page) => page.department === value)
          const ticked = others.filter((page) => sharing?.[value]?.includes(page.id))
          return (
            <div key={value} style={{ ...styles.card, ...(selected === value ? styles.active : {}) }}>
              <button
                type="button"
                aria-pressed={selected === value}
                onClick={() => void refineListData({ where: { or: [{ and: [clauseFor(value)] }] } })}
                style={styles.select}
              >
                <span style={styles.name}>{label}</span>
                <span style={styles.sub}>{counts[value] ?? '…'} events</span>
                {ticked.length > 0 && (
                  <span style={styles.sub}>
                    All shown on {ticked.map((page) => page.navLabel || page.title).join(', ')}
                  </span>
                )}
              </button>
              {sharing && others.length > 0 && (
                <div style={styles.row}>
                  <button
                    type="button"
                    aria-expanded={openCard === value}
                    onClick={() => setOpenCard(openCard === value ? null : value)}
                    style={{ ...styles.chip, ...(openCard === value ? styles.active : {}) }}
                  >
                    Also show in…
                  </button>
                  {openCard === value &&
                    others.map((page) => (
                      <label key={page.id} style={styles.option}>
                        <input
                          type="checkbox"
                          checked={Boolean(sharing[value]?.includes(page.id))}
                          disabled={saving}
                          onChange={() => void togglePage(value, page)}
                        />
                        {page.navLabel || page.title}
                      </label>
                    ))}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
