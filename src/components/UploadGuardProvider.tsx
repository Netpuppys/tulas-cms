'use client'

// Checks every file an editor tries to upload IN THE BROWSER, before
// anything is sent to the server, and shows a toast explaining what's wrong
// (wrong format, or over 2 MB). Rules: src/lib/uploadRules.ts (WebP images
// up to 2 MB, plus PDFs). The server enforces the same rules again
// (src/collections/Media.ts) - this just gives editors the answer
// immediately instead of after a failed upload.
//
// Registered once as an admin-wide provider (payload.config.ts) instead of
// customising each of Payload's upload UIs, because there are many of them:
// the Media "Create new" form, the bulk-upload drawer, the upload fields'
// "Create new" drawers, drag-and-drop dropzones, and pasting/dropping
// images into rich text. They all go through the same few browser events,
// which this listens to in the capture phase on `window` - i.e. before
// Payload's own handlers get the event - and stops a bad file there.
//
// Layer 1 - selection time (best feedback, the moment a file is chosen):
//   - `change` on a file input (the "Select a file" pickers)
//   - `drop` of files (dropzones, rich text)
//   - `paste` of files into a dropzone or the rich-text editor
//   When several files are chosen at once, the allowed ones still go
//   through and only the rejected ones are dropped (and listed in the toast).
//
// Layer 2 - send time (catch-all): a few upload paths create the file in
//   code rather than from a user event (the "Paste URL" option, images
//   embedded in HTML pasted into rich text). Right before the admin sends a
//   file to the Media API, it's checked once more; a bad one is answered
//   locally with the same error shape the server would use, so Payload
//   shows its normal error toast and nothing is ever sent.
//
// A custom file input that reads a file locally and does NOT upload it to
// Media (e.g. FeeHtmlPickerField's .html picker) opts out by sitting inside
// an element with data-upload-guard="off".

import React, { useEffect } from 'react'
import { toast, useConfig } from '@payloadcms/ui'
import { getUploadRejection } from '../lib/uploadRules'

const OPT_OUT_SELECTOR = '[data-upload-guard="off"]'
// Drop events this guard re-dispatches with only the allowed files; they
// must not be checked (and stopped) a second time.
const replayedDrops = new WeakSet<Event>()

function partition(files: FileList) {
  const accepted: File[] = []
  const messages: string[] = []
  for (const file of Array.from(files)) {
    const rejection = getUploadRejection(file)
    if (rejection) messages.push(rejection)
    else accepted.push(file)
  }
  return { accepted, messages }
}

function toFileList(files: File[]): FileList {
  const transfer = new DataTransfer()
  files.forEach((file) => transfer.items.add(file))
  return transfer.files
}

function showRejections(messages: string[], acceptedCount: number) {
  const title =
    acceptedCount > 0
      ? `${messages.length} file${messages.length === 1 ? ' was' : 's were'} skipped — the other ${acceptedCount} will be uploaded.`
      : messages.length === 1
        ? 'This file was not uploaded.'
        : `None of these ${messages.length} files were uploaded.`
  toast.error(
    <div>
      <strong>{title}</strong>
      <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
        {messages.map((message, i) => (
          <li key={i}>{message}</li>
        ))}
      </ul>
    </div>,
    { duration: 10000 },
  )
}

function isOptedOut(target: EventTarget | null) {
  return target instanceof Element && Boolean(target.closest(OPT_OUT_SELECTOR))
}

export default function UploadGuardProvider({ children }: { children?: React.ReactNode }) {
  const {
    config: {
      routes: { api: apiRoute },
    },
  } = useConfig()

  useEffect(() => {
    // --- Layer 1: selection time -----------------------------------------
    const onChange = (event: Event) => {
      const input = event.target
      if (!(input instanceof HTMLInputElement) || input.type !== 'file' || !input.files?.length) return
      if (isOptedOut(input)) return
      const { accepted, messages } = partition(input.files)
      if (!messages.length) return
      showRejections(messages, accepted.length)
      if (accepted.length) {
        // Payload's handler reads `input.files` after this, so it only
        // ever sees the allowed files.
        input.files = toFileList(accepted)
        return
      }
      event.stopImmediatePropagation()
      // Clear it so choosing the same (fixed) filename again still fires.
      input.value = ''
    }

    const onDrop = (event: DragEvent) => {
      if (replayedDrops.has(event)) return
      const files = event.dataTransfer?.files
      if (!files?.length || isOptedOut(event.target)) return
      const { accepted, messages } = partition(files)
      if (!messages.length) return
      // Stop the original drop (and the browser opening the file in the tab).
      event.preventDefault()
      event.stopImmediatePropagation()
      const target = event.target instanceof Element ? event.target : null
      let replayed = false
      if (accepted.length && target) {
        // A drop's file list is read-only, so re-send the drop to the same
        // spot carrying only the allowed files.
        try {
          const replay = new DragEvent('drop', {
            bubbles: true,
            cancelable: true,
            composed: true,
            clientX: event.clientX,
            clientY: event.clientY,
            screenX: event.screenX,
            screenY: event.screenY,
            dataTransfer: (() => {
              const transfer = new DataTransfer()
              accepted.forEach((file) => transfer.items.add(file))
              return transfer
            })(),
          })
          replayedDrops.add(replay)
          target.dispatchEvent(replay)
          replayed = true
        } catch {
          // Very old browser without DragEvent/DataTransfer constructors:
          // fall through and reject the whole drop instead.
        }
      }
      if (!replayed) {
        // Nothing was dropped after all - clear the dropzone's highlight.
        target?.dispatchEvent(new Event('dragleave', { bubbles: true, cancelable: true }))
      }
      showRejections(messages, replayed ? accepted.length : 0)
    }

    const onPaste = (event: ClipboardEvent) => {
      const clipboard = event.clipboardData
      if (!clipboard?.files?.length) return
      const target = event.target instanceof Element ? event.target : null
      if (!target || isOptedOut(target)) return
      // Only pastes that would actually become uploads. Copying from
      // Word/Excel also puts an image of the selection on the clipboard
      // next to the HTML; the rich-text editor pastes that as text, not as
      // an upload, so it must not be blocked here.
      const inDropzone = Boolean(target.closest('.dropzone'))
      const inRichText =
        Boolean(target.closest('[data-lexical-editor="true"]')) && !clipboard.types.includes('text/html')
      if (!inDropzone && !inRichText) return
      const { messages } = partition(clipboard.files)
      if (!messages.length) return
      event.preventDefault()
      event.stopImmediatePropagation()
      showRejections(messages, 0)
    }

    window.addEventListener('change', onChange, true)
    window.addEventListener('drop', onDrop, true)
    window.addEventListener('paste', onPaste, true)

    // --- Layer 2: send time ----------------------------------------------
    const mediaPath = new RegExp(`^${apiRoute.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/media(/[^/]+)?/?$`)
    const originalFetch = window.fetch
    const guardedFetch: typeof window.fetch = (input, init) => {
      try {
        const method = (init?.method || (input instanceof Request ? input.method : 'GET')).toUpperCase()
        const body = init?.body
        if ((method === 'POST' || method === 'PATCH') && body instanceof FormData) {
          const href = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
          const file = body.get('file')
          if (file instanceof File && mediaPath.test(new URL(href, window.location.href).pathname)) {
            const rejection = getUploadRejection(file)
            if (rejection) {
              return Promise.resolve(
                Response.json({ errors: [{ message: rejection }] }, { status: 400 }),
              )
            }
          }
        }
      } catch {
        // Never let the guard itself break a request - the server still checks.
      }
      return originalFetch(input, init)
    }
    window.fetch = guardedFetch

    return () => {
      window.removeEventListener('change', onChange, true)
      window.removeEventListener('drop', onDrop, true)
      window.removeEventListener('paste', onPaste, true)
      if (window.fetch === guardedFetch) window.fetch = originalFetch
    }
  }, [apiRoute])

  return <>{children}</>
}
