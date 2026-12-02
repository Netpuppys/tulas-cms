// Single source of truth for what the Media collection accepts.
//
// Imported by BOTH the server (src/collections/Media.ts, the real gate) and
// the admin panel's in-browser upload guard
// (src/components/UploadGuardProvider.tsx, which rejects a bad file the
// moment an editor picks/drops/pastes it, with a toast, before anything is
// sent). Keeping the rules here means the two can never disagree about
// what is allowed. This file must stay free of Node-only imports (fs, etc.)
// because it ships to the browser too.
//
// The rules:
//   - Images: WebP only, 2 MB max.
//   - PDFs: still allowed (Academic Notifications attach PDFs through
//     Media), up to the overall upload ceiling below.
//   - Anything else (JPG, PNG, SVG, AVIF, spreadsheets, ...): rejected.
//
// These only apply to NEW files. Existing Media docs uploaded before this
// rule (JPG/PNG/SVG/...) are left untouched and remain editable.

export const WEBP_MIME = 'image/webp'
export const PDF_MIME = 'application/pdf'
export const ALLOWED_UPLOAD_MIME_TYPES = [WEBP_MIME, PDF_MIME]

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024
/** Overall ceiling for any single upload (used by payload.config.ts). PDFs are bounded only by this. */
export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024

/** Short hint appended to every image upload field's description in the admin panel. */
export const IMAGE_UPLOAD_HINT = 'Images must be WebP (.webp), 2 MB max.'
/** Full rule, shown on the Media collection itself. */
export const UPLOAD_RULES_TEXT =
  'Images must be WebP (.webp) and 2 MB or smaller. PDF files are also accepted. Other formats (JPG, PNG, SVG, etc.) are rejected — convert them to WebP first.'

const MIME_BY_EXTENSION: Record<string, string> = {
  webp: WEBP_MIME,
  pdf: PDF_MIME,
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  jfif: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  svg: 'image/svg+xml',
  avif: 'image/avif',
  heic: 'image/heic',
  heif: 'image/heif',
  bmp: 'image/bmp',
  tif: 'image/tiff',
  tiff: 'image/tiff',
}

function formatMB(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function imageLabel(mime: string): string {
  const subtype = mime.split('/')[1] || ''
  if (subtype === 'jpeg') return 'JPG'
  if (subtype.startsWith('svg')) return 'SVG'
  return subtype.toUpperCase()
}

export type UploadCandidate = {
  name: string
  /** MIME type as reported by the browser / request. May be empty. */
  type?: string
  size: number
}

/**
 * Returns `null` when the file may be uploaded, otherwise a message to show
 * the editor explaining why it was rejected and what to do instead.
 */
export function getUploadRejection(file: UploadCandidate): string | null {
  const ext = (file.name.split('.').pop() || '').toLowerCase()
  // Browsers occasionally report an empty type (e.g. an OS without a WebP
  // association), so fall back to the extension in that case.
  const mime = (file.type || MIME_BY_EXTENSION[ext] || '').toLowerCase()
  const name = `"${file.name}"`

  if (mime === WEBP_MIME) {
    if (file.size > MAX_IMAGE_BYTES) {
      return `${name} is ${formatMB(file.size)}. Images must be 2 MB or smaller — compress it and try again.`
    }
    return null
  }
  if (mime === PDF_MIME) {
    if (file.size > MAX_UPLOAD_BYTES) {
      return `${name} is ${formatMB(file.size)}. PDFs must be 20 MB or smaller.`
    }
    return null
  }
  if (mime.startsWith('image/')) {
    return `${name} is in ${imageLabel(mime)} format. Only WebP (.webp) images can be uploaded — convert it to WebP (2 MB max) first.`
  }
  return `${name} can't be uploaded. Only WebP images (2 MB max) and PDF files are allowed.`
}

/**
 * Identifies an allowed type from a file's first bytes (its "magic
 * number"), so a JPG renamed to .webp can't sneak past the server. Returns
 * `null` for anything that isn't a real WebP or PDF.
 */
export function sniffAllowedMimeType(bytes: Uint8Array): string | null {
  const ascii = (start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end))
  if (bytes.length >= 12 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return WEBP_MIME
  // The PDF spec allows the %PDF- header anywhere in the first 1 KB.
  if (ascii(0, Math.min(bytes.length, 1024)).includes('%PDF-')) return PDF_MIME
  return null
}
