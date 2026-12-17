'use client'

import { useConfig, useListQuery } from '@payloadcms/ui'
import React, { useEffect, useState } from 'react'

import { SCHOOL_OPTIONS } from '../lib/schools'

const LEVELS = [
  { value: 'undergraduate', label: 'UG' },
  { value: 'postgraduate', label: 'PG' },
  { value: 'diploma', label: 'Diploma' },
]

// Until a school is picked only the cards are shown; searching or using the
// Filters panel still brings the regular table up.
const HIDE_TABLE = `
.collection-list--courses .collection-list__tables,
.collection-list--courses .page-controls { display: none; }
`

const styles = {
  wrap: { marginBottom: 24 },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12 },
  card: { display: 'block', width: '100%', padding: 16, borderRadius: 8, textAlign: 'left', cursor: 'pointer', color: 'var(--theme-text)', background: 'var(--theme-elevation-50)', border: '1px solid var(--theme-elevation-150)' },
  active: { background: 'var(--theme-elevation-150)', border: '1px solid var(--theme-text)' },
  name: { display: 'block', fontWeight: 600, fontSize: 14 },
  sub: { display: 'block', marginTop: 6, fontSize: 12, color: 'var(--theme-elevation-600)' },
  row: { display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 16 },
  chip: { padding: '6px 14px', borderRadius: 999, cursor: 'pointer', color: 'var(--theme-text)', background: 'var(--theme-elevation-50)', border: '1px solid var(--theme-elevation-150)' },
  list: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 8, marginTop: 16 },
  course: { padding: '10px 14px', borderRadius: 6, color: 'var(--theme-text)', textDecoration: 'none', background: 'var(--theme-elevation-50)', border: '1px solid var(--theme-elevation-150)' },
  hint: { marginTop: 16, fontSize: 13, color: 'var(--theme-elevation-600)' },
} satisfies Record<string, React.CSSProperties>

type CoursePage = {
  id: string
  title: string
  navLabel?: string
  department?: string
  level?: string
  status?: string
}

export default function CourseSchoolBrowser() {
  const { config } = useConfig()
  const { query } = useListQuery()
  const [pages, setPages] = useState<CoursePage[] | null>(null)
  const [school, setSchool] = useState<string | null>(null)
  const [level, setLevel] = useState<string | null>(null)
  const apiRoute = `${config.serverURL ?? ''}${config.routes.api}`
  const adminRoute = config.routes.admin

  useEffect(() => {
    const select = ['title', 'navLabel', 'department', 'level', 'status']
      .map((f) => `select[${f}]=true`)
      .join('&')
    void fetch(`${apiRoute}/courses?limit=1000&depth=0&sort=title&joins=false&${select}`, {
      credentials: 'include',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => setPages(json?.docs ?? []))
  }, [apiRoute])

  const inSchool = (s: string) => (pages ?? []).filter((p) => p.department === s)
  const shown = school
    ? inSchool(school).filter((p) => (level ? p.level === level : true))
    : []
  const pickSchool = (s: string) => {
    setSchool(s)
    // Open on the first level that actually has courses.
    setLevel(LEVELS.find((l) => inSchool(s).some((p) => p.level === l.value))?.value ?? null)
  }

  return (
    <div style={styles.wrap}>
      {!query.where && !query.search && <style>{HIDE_TABLE}</style>}
      <div style={styles.grid}>
        {SCHOOL_OPTIONS.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            aria-pressed={school === value}
            onClick={() => pickSchool(value)}
            style={{ ...styles.card, ...(school === value ? styles.active : {}) }}
          >
            <span style={styles.name}>{label}</span>
            <span style={styles.sub}>
              {pages ? `${inSchool(value).length} courses` : '…'}
            </span>
          </button>
        ))}
      </div>
      {school && (
        <>
          <div style={styles.row}>
            {LEVELS.map((l) => {
              const count = inSchool(school).filter((p) => p.level === l.value).length
              if (!count && l.value === 'diploma') return null
              return (
                <button
                  key={l.value}
                  type="button"
                  aria-pressed={level === l.value}
                  onClick={() => setLevel(l.value)}
                  style={{ ...styles.chip, ...(level === l.value ? styles.active : {}) }}
                >
                  {l.label} ({count})
                </button>
              )
            })}
          </div>
          {shown.length === 0 ? (
            <div style={styles.hint}>No courses here yet.</div>
          ) : (
            <div style={styles.list}>
              {shown.map((p) => (
                <a key={p.id} href={`${adminRoute}/collections/courses/${p.id}`} style={styles.course}>
                  {p.navLabel || p.title}
                  {p.status !== 'published' && <span style={styles.sub}>Draft</span>}
                </a>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}
