import type { CollectionAfterReadHook, CollectionBeforeChangeHook } from 'payload'
import { LOGO_BLOCK_SLUGS } from '../collections/Blocks'

// Course logo sections (Certifications & Projects / Internships / Placements,
// see logoBlockFields in Blocks.ts) can be set to "Same as another course".
// These hooks make that work without the website knowing about it: every
// course read fills such a section's `images` with the chosen course's
// images for the same section, so tulas_rev just reads `images` as usual.

type LogoSection = {
  blockType?: string
  source?: 'own' | 'course' | null
  sourceCourse?: string | { id?: string } | null
  images?: unknown[] | null
}

const isLogoSection = (s: unknown): s is LogoSection =>
  Boolean(s) && LOGO_BLOCK_SLUGS.includes((s as LogoSection).blockType as string)

const idOf = (v: LogoSection['sourceCourse']): string | undefined =>
  (typeof v === 'object' ? v?.id : v) || undefined

// Course ids already being resolved in this chain (MBA -> BBA -> ...), so a
// loop such as BBA using MBA's logos while MBA uses BBA's ends instead of
// recursing forever. A section caught in a loop shows no logos.
const CHAIN_KEY = 'logoSourceChain'

export const resolveLogoSources: CollectionAfterReadHook = async ({ doc, req, context }) => {
  const sections: unknown[] | undefined = doc?.sections
  if (!Array.isArray(sections)) return doc

  const linked = sections.filter(
    (s): s is LogoSection => isLogoSection(s) && s.source === 'course',
  )
  if (!linked.length) return doc

  const chain: string[] = [...((context?.[CHAIN_KEY] as string[]) || []), String(doc.id)]
  // One fetch per source course, even when several sections point at it.
  const sources = new Map<string, Promise<unknown[] | undefined>>()

  const loadSections = (id: string) => {
    if (!sources.has(id)) {
      sources.set(
        id,
        chain.includes(id)
          ? Promise.resolve(undefined)
          : req.payload
              .findByID({
                collection: 'courses',
                id,
                depth: 1, // populate the source's images
                select: { sections: true },
                overrideAccess: true, // the source course may still be a draft
                context: { [CHAIN_KEY]: chain },
              })
              .then((source) => source?.sections as unknown[] | undefined)
              .catch(() => undefined), // deleted course
      )
    }
    return sources.get(id)!
  }

  await Promise.all(
    linked.map(async (section) => {
      const id = idOf(section.sourceCourse)
      const sourceSections = id ? await loadSections(id) : undefined
      const match = sourceSections?.find(
        (s): s is LogoSection => isLogoSection(s) && s.blockType === section.blockType,
      )
      section.images = match?.images || []
    }),
  )

  return doc
}

// Stores only what the chosen option uses: a "Same as another course"
// section keeps no images of its own (the ones read in above are the other
// course's), and a "Pick images" section forgets any course it once pointed at.
export const cleanLogoSources: CollectionBeforeChangeHook = ({ data }) => {
  if (Array.isArray(data?.sections)) {
    for (const section of data.sections) {
      if (!isLogoSection(section)) continue
      if (section.source === 'course') section.images = []
      else section.sourceCourse = null
    }
  }
  return data
}
