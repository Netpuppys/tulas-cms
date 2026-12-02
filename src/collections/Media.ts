import type { CollectionConfig, Endpoint, PayloadRequest, Where } from 'payload'
import { APIError } from 'payload'
import { getTranslation } from '@payloadcms/translations'
import { status as httpStatus } from 'http-status'
import {
  ALLOWED_UPLOAD_MIME_TYPES,
  PDF_MIME,
  UPLOAD_RULES_TEXT,
  WEBP_MIME,
  getUploadRejection,
  sniffAllowedMimeType,
} from '../lib/uploadRules'

// --- Why deleting even ONE image can 500 the public website ---------------
// Payload wraps every delete in a MongoDB transaction/session, opened
// before any of our hooks run and held open for the ENTIRE delete —
// including the slow part: the network round trip to S3 to remove the
// actual file (a few seconds). On a free-tier, resource-throttled Atlas
// cluster, holding a transaction open for a few seconds is enough to slow
// down or fail *other* concurrent requests (like the public site's own
// reads), even for a single delete - this isn't about concurrency/volume.
//
// Payload's Local API supports a `disableTransaction: true` option that
// skips opening that transaction entirely, but the REST endpoints Payload
// registers automatically (used by the admin panel) never pass it - there
// is no query param or header to opt into it from the outside. The only
// way to use it is to call the Local API (`req.payload.delete(...)`)
// ourselves. So the two endpoints below re-implement Payload's own default
// delete routes (same paths, methods, and response shapes, so the admin
// panel's built-in delete UI keeps working exactly as before) but go
// through the Local API with `disableTransaction: true`, so a delete's S3
// round trip no longer holds any database connection hostage.
async function parseWhere(req: PayloadRequest): Promise<Where | undefined> {
  const raw = (req.query as Record<string, unknown> | undefined)?.where
  if (!raw) return undefined
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as Where
    } catch {
      return undefined
    }
  }
  return raw as Where
}

const deleteManyEndpoint: Endpoint = {
  path: '/',
  method: 'delete',
  handler: async (req) => {
    try {
      const where = await parseWhere(req)
      if (!where) {
        return Response.json({ docs: [], errors: [{ message: "Missing 'where' query of documents to delete." }] }, { status: 400 })
      }
      const collection = req.payload.collections.media.config
      const result = await req.payload.delete({
        collection: 'media',
        where,
        req,
        overrideAccess: false,
        disableTransaction: true,
      })
      if (result.errors.length === 0) {
        const message = req.t('general:deletedCountSuccessfully', {
          count: result.docs.length,
          label: getTranslation(collection.labels[result.docs.length === 1 ? 'singular' : 'plural'], req.i18n),
        })
        return Response.json({ ...result, message }, { status: httpStatus.OK })
      }
      const errors = result.errors.map((error) => (error.isPublic ? error : { ...error, message: 'Something went wrong.' }))
      const total = result.docs.length + errors.length
      const message = req.t('error:unableToDeleteCount', {
        count: errors.length,
        label: getTranslation(collection.labels[total === 1 ? 'singular' : 'plural'], req.i18n),
        total,
      })
      return Response.json({ ...result, errors, message }, { status: httpStatus.BAD_REQUEST })
    } catch (err) {
      // Never let this throw - a thrown error here hits Payload's generic
      // error-response path, which is missing the `docs` key that the
      // admin panel's bulk-delete UI reads unconditionally, and that's
      // exactly the crash we're trying to get away from.
      const message = err instanceof APIError && err.isPublic ? err.message : 'Something went wrong while deleting.'
      return Response.json({ docs: [], errors: [{ message }] }, { status: 400 })
    }
  },
}

const deleteByIDEndpoint: Endpoint = {
  path: '/:id',
  method: 'delete',
  handler: async (req) => {
    try {
      const id = req.routeParams?.id as string | undefined
      if (!id) {
        return Response.json({ message: req.t('general:notFound') }, { status: httpStatus.NOT_FOUND })
      }
      const doc = await req.payload.delete({
        collection: 'media',
        id,
        req,
        overrideAccess: false,
        disableTransaction: true,
      })
      if (!doc) {
        return Response.json({ message: req.t('general:notFound') }, { status: httpStatus.NOT_FOUND })
      }
      return Response.json({ doc, message: req.t('general:deletedSuccessfully') }, { status: httpStatus.OK })
    } catch (err) {
      const message = err instanceof APIError && err.isPublic ? err.message : 'Something went wrong while deleting.'
      const status = err instanceof APIError ? err.status : 400
      return Response.json({ message }, { status })
    }
  },
}
// --------------------------------------------------------------------------

// --- Bulk-delete cap ------------------------------------------------------
// Deleting several files at once means the server deletes every one of
// them from S3 + Mongo inside a single request before it can respond —
// each S3 delete is a network round trip, so a big batch keeps that
// request (and the connection it's using) busy for a while on a small,
// shared free-tier cluster. Capping the batch size keeps any one delete
// request short.
//
// IMPORTANT: we do NOT enforce this by throwing an error from a hook.
// Payload's built-in admin bulk-delete UI has a bug (confirmed by reading
// its shipped source): when a beforeOperation hook throws, the server's
// error response has no top-level `docs` key, but the admin client
// unconditionally reads `json.docs.length` on the response — which throws
// a TypeError on that missing key, so the editor sees a generic "unknown
// error occurred" toast instead of our real message, and the delete UI is
// left broken. So instead, when a batch is over the cap, we quietly
// rewrite the delete query to match zero documents (so the operation
// still completes normally, returning a valid `{ docs: [], errors: [] }`
// shape) and add our own friendly message to `result.errors` in
// afterOperation below — which the admin UI already knows how to display
// as a normal error toast, without crashing.
const MAX_BULK_DELETE = 4
// A value that can never match a real Mongo ObjectId, used to make the
// delete query match nothing once a batch is rejected.
const NO_MATCH_ID = '000000000000000000000000'

// --- Upload rules: WebP images (2MB max) + PDFs only ----------------------
// The rules themselves live in src/lib/uploadRules.ts, shared with the
// admin panel's in-browser guard (src/components/UploadGuardProvider.tsx),
// which already rejects bad files with a toast before anything is sent.
// This is the server-side gate behind it, for anything that bypasses the
// admin UI (API calls, scripts, a stale browser tab).
//
// Runs from beforeOperation - i.e. BEFORE Payload's own `upload.mimeTypes`
// check below (which only produces a terse "Invalid MIME type: image/jpeg.")
// and before an upload-concurrency slot is taken, so a rejected file never
// holds a slot. It only looks at `req.file`, the newly uploaded file: edits
// to existing docs (alt text etc.) carry no file and are never blocked, even
// for legacy JPG/PNG images or ones over 2MB uploaded before this rule.
//
// The type comes from the file's actual bytes, not its name or the
// browser-reported type, so a JPG renamed to .webp is still rejected.
function assertAllowedUpload(req: PayloadRequest) {
  const file = req.file
  if (!file) return
  let type = file.mimetype
  // `data` is empty only if Payload streamed the file to a temp file
  // instead; in that case fall through to Payload's own byte check
  // (upload.mimeTypes), which reads temp files itself.
  if (file.data && file.data.length > 0) {
    const sniffed = sniffAllowedMimeType(file.data)
    if (sniffed) {
      type = sniffed
    } else if (type === WEBP_MIME || type === PDF_MIME) {
      throw new APIError(
        `"${file.name}" is not a real ${type === WEBP_MIME ? 'WebP image' : 'PDF'} — its contents are a different format (it was probably just renamed). ${UPLOAD_RULES_TEXT}`,
        400,
      )
    }
  }
  const rejection = getUploadRejection({ name: file.name, type, size: file.size })
  if (rejection) throw new APIError(rejection, 400)
}

// --- Auto-fill alt text instead of blocking the save ---------------------
// `alt` is `required: true` below (it should be — screen readers and SEO
// depend on it), but Payload's admin panel only checks required fields
// client-side on the SINGLE-file upload form. The bulk-upload drawer's
// per-file quick-edit panel does not run that same check before firing the
// request, so leaving `alt` empty there previously meant: request goes out
// → server rejects it as a validation error → editor sees a failure after
// the fact, one per file, for a batch upload.
//
// Rather than trying to patch Payload's bulk-upload drawer's client-side
// validation (admin-UI internals that could change between Payload
// versions), this guarantees correctness at the data layer instead: if an
// editor doesn't type alt text, we derive a reasonable one from the
// filename automatically, before Payload's required-field check ever runs.
// That means the request can never fail for a missing `alt` — no error
// after the request, on any upload path (single or bulk), no matter what
// the admin UI does or doesn't validate client-side. Editors who want more
// descriptive alt text remain free to edit it afterwards.
function humanizeFilename(filename?: string): string {
  if (!filename) return ''
  const base = filename.replace(/\.[^/.]+$/, '')
  return base
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

// --- Bulk-upload concurrency limiter -------------------------------------
// When an editor drags several files into the admin panel's Media list and
// uses the built-in bulk-upload drawer, the BROWSER fires one upload
// request per file, all at once, in parallel. Each of those requests can
// land on a separate Vercel serverless instance, and each instance opens
// its own MongoDB connection — a burst of 15-20 simultaneous uploads can
// spin up 15-20 concurrent instances, which is what pushes the shared M0
// cluster toward its connection ceiling and makes the CMS/site hang or show
// empty content for a few minutes.
//
// This throttles how many uploads are actually PROCESSED (image handling,
// S3 upload, DB write) at the same time, on the server, no matter how many
// requests arrive together — extra uploads simply wait a couple of seconds
// for a free slot instead of every single one hitting the database at once.
// This requires no change in how editors use the admin panel; the bulk
// upload drawer keeps working exactly as before, just safely.
//
// State has to live in MongoDB (not in-process memory) because each
// concurrent request can be a completely separate serverless instance with
// no shared memory. Each acquired slot is its own document with a short
// TTL, so if a request fails before it can release its slot (e.g. a
// validation error, which doesn't reach the release step), that slot
// expires and frees itself automatically within a minute — this can never
// permanently lock uploads out, only slow bursts down.
const MAX_CONCURRENT_UPLOADS = 3
// Lowered from 60s/45s: on the old M0 cluster these were sized to smooth
// out a burst of 15-20 parallel uploads. Now on M10 that burst is no longer
// the danger — a STUCK slot is. A slot only leaks when a create request
// throws before reaching afterOperation (e.g. a rejected file type, a
// validation error) - harmless on its own, since the slot self-expires. But
// if an editor retries several times in under a minute (exactly what
// happens while debugging an upload error), those leaked slots can stack up
// and fill all 3 at once, making the NEXT, perfectly valid upload sit
// silently polling for the full timeout with no on-screen feedback - which
// looks indistinguishable from the admin panel being frozen. Shorter values
// bound that wait to something an editor won't mistake for a hang, and
// bound how long a leaked slot can block anyone else.
const LOCK_TTL_SECONDS = 20
const ACQUIRE_TIMEOUT_MS = 8000
const POLL_INTERVAL_MS = 400
const LOCKS_COLLECTION = '_uploadLocks'

let ttlIndexEnsured = false

async function ensureLockCollection(db: any) {
  if (ttlIndexEnsured) return
  try {
    await db.collection(LOCKS_COLLECTION).createIndex({ createdAt: 1 }, { expireAfterSeconds: LOCK_TTL_SECONDS })
  } catch {
    // createIndex refuses to change an existing index's options — it just
    // throws IndexOptionsConflict. That matters here specifically because
    // this database already ran an earlier version of this code with
    // LOCK_TTL_SECONDS = 60; without this fallback, that old 60s index
    // would silently stick around forever and the new, shorter value below
    // would never actually take effect in production. `collMod` is the
    // Mongo command that updates a TTL index's expiry in place.
    try {
      await db.command({
        collMod: LOCKS_COLLECTION,
        index: { keyPattern: { createdAt: 1 }, expireAfterSeconds: LOCK_TTL_SECONDS },
      })
    } catch {
      // Another concurrent instance is racing to do the same thing, or the
      // collection doesn't exist yet on this connection — either way,
      // harmless to ignore; this whole guard is best-effort.
    }
  }
  ttlIndexEnsured = true
}

async function acquireUploadSlot(db: any) {
  await ensureLockCollection(db)
  const deadline = Date.now() + ACQUIRE_TIMEOUT_MS
  while (Date.now() < deadline) {
    const activeCount = await db.collection(LOCKS_COLLECTION).countDocuments({})
    if (activeCount < MAX_CONCURRENT_UPLOADS) {
      const { insertedId } = await db.collection(LOCKS_COLLECTION).insertOne({ createdAt: new Date() })
      return insertedId
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS))
  }
  throw new APIError(
    'The server is busy processing other uploads right now. Please wait a few seconds and try again.',
    503,
  )
}

async function releaseUploadSlot(db: any, lockId: unknown) {
  if (!lockId) return
  await db
    .collection(LOCKS_COLLECTION)
    .deleteOne({ _id: lockId })
    .catch(() => {}) // best-effort — the TTL index cleans up if this ever fails
}
// --------------------------------------------------------------------------

export const Media: CollectionConfig = {
  slug: 'media',
  admin: {
    description: UPLOAD_RULES_TEXT,
  },
  access: {
    read: () => true,
  },
  fields: [
    {
      name: 'alt',
      type: 'text',
      required: true,
    },
    // Overrides the validator Payload attaches to its built-in `mimeType`
    // field when `upload.mimeTypes` is set. Payload's version re-checks the
    // STORED type on every save, which would make every legacy JPG/PNG/SVG
    // doc (uploaded before the WebP-only rule) impossible to edit — even
    // just fixing its alt text. This one only checks when a new file is
    // actually being uploaded. (Payload merges a field declared here with
    // its own built-in field of the same name; only `validate` changes.)
    {
      name: 'mimeType',
      type: 'text',
      validate: (value: string | null | undefined, { req }: { req: PayloadRequest }) => {
        if (!req?.file) return true
        return value && ALLOWED_UPLOAD_MIME_TYPES.includes(value)
          ? true
          : `Invalid file type: '${value || 'unknown'}'. ${UPLOAD_RULES_TEXT}`
      },
    },
  ],
  upload: {
    // Only WebP images and PDFs (see src/lib/uploadRules.ts). Besides the
    // server-side byte check, this also makes the admin's file picker show
    // only .webp/.pdf files. Existing docs of other types are unaffected.
    mimeTypes: ALLOWED_UPLOAD_MIME_TYPES,
    // NOTE: `allowRestrictedFileTypes` used to be set here to let the
    // course "Fee Table" block upload .html files through this collection.
    // That design was replaced (see FeeHtmlPickerField.tsx / Blocks.ts) -
    // the fee-table HTML is now read client-side and never touches Media
    // or S3 at all, so this collection no longer needs to accept restricted
    // file types (executables, .html, etc.). Left off deliberately: Media
    // is publicly readable (`access.read: () => true` below), so keeping
    // this narrow is the safer default now that nothing here needs it.
    //
    // Every image on the site is served by this collection's file route,
    // which proxies through to S3 (needed so Payload's read-access rules
    // are enforced) - but without a Cache-Control header, that means every
    // single view of an image is a fresh S3 request, browser or CDN cache
    // or not. That's what triggered the AWS free-tier usage alert. Since
    // Media is publicly readable anyway (`access.read: () => true` above),
    // it's safe to let browsers AND Vercel's own CDN cache these responses
    // instead of re-asking S3 every time - this is the single biggest lever
    // for cutting S3 request volume.
    //
    // 2 days, not "forever": if someone deletes an image and later uploads
    // a *different* file that happens to land on the same generated
    // filename, a browser caching "forever" would keep showing the old
    // image for that visitor indefinitely. Capping it at 2 days (plus a
    // 12-hour stale-while-revalidate grace window) still eliminates the
    // vast majority of repeat S3 requests, while keeping that edge case
    // short-lived instead of permanent.
    //
    // NOTE on "clear the cache when an edit succeeds": normal edits already
    // do this automatically, with no extra code needed. Payload checks for
    // filename collisions against EVERY doc, including the one you're
    // currently editing - so re-uploading a replacement file (even with the
    // exact same original name) always gets assigned a brand-new filename,
    // which means a brand-new URL, which is a cache miss by definition, not
    // a stale hit. The 2-day cap above only bounds the one case that isn't
    // automatically covered: fully deleting a doc, then later uploading an
    // unrelated file that happens to reuse that now-freed filename.
    modifyResponseHeaders: ({ headers }) => {
      headers.set('Cache-Control', 'public, max-age=172800, stale-while-revalidate=43200')
      return headers
    },
  },
  // These shadow Payload's own default delete routes (same path + method),
  // so the admin panel's existing delete buttons keep working unchanged -
  // see the big comment above for why this is necessary.
  endpoints: [deleteManyEndpoint, deleteByIDEndpoint],
  hooks: {
    beforeOperation: [
      async ({ operation, args, req }) => {
        if (operation === 'create' || operation === 'update') {
          // Throws (400, with an editor-friendly message) for a disallowed
          // new file. Deliberately before the slot is acquired below.
          assertAllowedUpload(req)
        }
        if (operation === 'create') {
          // THE BUG: this used to await acquireUploadSlot() with nothing
          // catching a failure. acquireUploadSlot only ever fails in two
          // ways - it times out (all 3 slots busy, including any leaked
          // from an editor's own earlier failed attempts - see the comment
          // above MAX_CONCURRENT_UPLOADS) or a transient DB hiccup - and
          // either one used to throw straight out of this hook. That's the
          // same class of admin-UI-crash bug already found and fixed for
          // bulk-delete below: a thrown beforeOperation hook produces an
          // error response the admin's upload UI isn't guaranteed to
          // handle cleanly, so instead of a clear error toast, an editor
          // could see the save silently hang and then the form/drawer stop
          // responding - exactly "freezes, nothing opens." Our own
          // concurrency guard should never be able to make an upload WORSE
          // than not having the guard at all, so it now fails OPEN: any
          // problem acquiring a slot just skips the throttle for this one
          // upload instead of blocking or crashing it.
          try {
            const db = req.payload.db.connection.db
            req.context.uploadLockId = await acquireUploadSlot(db)
          } catch (err) {
            req.payload.logger.warn({ err, msg: 'Upload concurrency slot unavailable - proceeding without it.' })
          }
          return
        }
        if (operation === 'delete') {
          try {
            const where = (args as { where?: Where } | undefined)?.where
            if (where) {
              const { totalDocs } = await req.payload.count({ collection: 'media', req, where })
              if (totalDocs > MAX_BULK_DELETE) {
                req.context.bulkDeleteRejectedCount = totalDocs
                // Match nothing instead of throwing - see the note above
                // MAX_BULK_DELETE for why throwing here is unsafe. Cast to
                // `any`: this return shape is only valid for the 'delete'
                // operation, which we've already confirmed above, but the
                // hook's type covers every operation's args at once.
                return { ...args, where: { id: { equals: NO_MATCH_ID } } } as any
              }
            }
          } catch {
            // If the guard itself fails (e.g. a transient DB hiccup while
            // counting), fail OPEN rather than block the delete - a broken
            // guard should never be able to trigger the admin UI's crash
            // bug on its own.
          }
        }
      },
    ],
    beforeValidate: [
      ({ data }) => {
        if (data && !String(data.alt || '').trim()) {
          data.alt = humanizeFilename(data.filename) || 'Untitled image'
        }
        return data
      },
      // (The 2MB size check that used to live here moved into
      // assertAllowedUpload above. It read `data.filesize`, which Payload
      // also fills in from the STORED doc on a plain edit - so any existing
      // image over 2MB could no longer be edited at all, not even its alt
      // text.)
    ],
    afterOperation: [
      async ({ operation, req, result }) => {
        if (operation === 'create') {
          await releaseUploadSlot(req.payload.db.connection.db, req.context?.uploadLockId)
        }
        if (operation === 'delete' && req.context?.bulkDeleteRejectedCount) {
          const totalDocs = req.context.bulkDeleteRejectedCount as number
          const r = result as { docs?: unknown[]; errors?: Array<{ message: string; isPublic?: boolean }> }
          r.errors = [
            ...(r.errors || []),
            {
              isPublic: true,
              message: `You selected ${totalDocs} files — please delete ${MAX_BULK_DELETE} or fewer at a time. Nothing was deleted this time; deleting a large batch at once briefly slows down the live site.`,
            },
          ]
        }
        return result
      },
    ],
  },
}
