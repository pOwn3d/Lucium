// The scripts that put the JSON viewer in a page (json-view-engine.ts holds what they run). Two of them, sent to an isolated world of the page:
//  - the probe, short and fixed: whether the page is the one Chromium makes for a text that starts like JSON. Only then is the style sheet put in the page;
//  - the viewer itself: the scanner and the engine as text, then the words of the interface and the limits as data (the translator of the main process does not exist
//    in the page, and nothing is built from the page's text but by the engine, which puts it with `textContent`).

import { createJsonScanner } from './json-scan'
import { JSON_VIEW_STATE, jsonDocumentParts, jsonViewEngine, type JsonViewConfig, type JsonViewState } from './json-view-engine'

/** Whether the page is Chromium's document for a text that starts with `{` or `[`: the answer is `true` or `false`, nothing else leaves the page. */
export const JSON_VIEW_PROBE = `(() => {
  const parts = (${jsonDocumentParts.toString()})(document)
  return parts !== null && /^\\s*[\\[{]/.test(parts.pre.textContent.slice(0, 64))
})()`

/** The script that takes a viewer already in the page off first (a document that is read twice), then runs the engine; it answers with the engine's short state. */
export function jsonViewScript(config: JsonViewConfig): string {
  return `(() => {
  const before = globalThis.${JSON_VIEW_STATE}
  if (before) before.stop()
  return (${jsonViewEngine.toString()})((${createJsonScanner.toString()}), document, ${JSON.stringify(config)}, (${jsonDocumentParts.toString()})).then((handle) => {
    globalThis.${JSON_VIEW_STATE} = handle
    return handle.state
  })
})()`
}

const REASONS: readonly string[] = ['not-a-text-document', 'not-json', 'too-large', 'too-deep', 'too-many-values', 'syntax', 'empty', 'failed']

/** What the page answered, read again: the page is not trusted, so only a short fixed shape is taken. */
export function readJsonViewState(answer: unknown): JsonViewState | null {
  if (typeof answer !== 'object' || answer === null) return null
  const { ok, values, reason } = answer as { ok?: unknown; values?: unknown; reason?: unknown }
  if (ok === true && typeof values === 'number' && Number.isInteger(values) && values >= 0) return { ok: true, values }
  if (ok === false && typeof reason === 'string' && REASONS.includes(reason)) return { ok: false, reason: reason as Extract<JsonViewState, { ok: false }>['reason'] }
  return null
}
