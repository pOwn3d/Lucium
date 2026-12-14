// chrome.omnibox: an extension that declares a keyword ("omnibox": { "keyword": "gh" }) is reached from the command bar by typing the keyword, a
// space and some text. While the text is typed the extension is told of it (`onInputStarted`, `onInputChanged`) and hands back suggestions, which
// the bar lists as plain text; Enter hands it the text typed, or the one of the suggestion chosen (`onInputEntered`); leaving without Enter is
// told too (`onInputCancelled`). Nothing is told of a text that does not start with its keyword, nor from a private window or over a private tab.
// `onDeleteSuggestion` never fires. The keyword is read from the manifest by the engine; what the bar and the extension send is checked here.

import type { ExtensionInfo } from './ipc'

/** A keyword has no space and no control character, and is short: the same shape as the quick searches of the command bar. */
const KEYWORD = /^[^\s\p{Cc}]{1,30}$/u

/** The keyword an extension declared in its manifest, or undefined when it declared none that is usable. */
export function omniboxKeywordOf(manifest: unknown): string | undefined {
  if (typeof manifest !== 'object' || manifest === null) return undefined
  const omnibox = (manifest as { omnibox?: unknown }).omnibox
  if (typeof omnibox !== 'object' || omnibox === null) return undefined
  const keyword = (omnibox as { keyword?: unknown }).keyword
  return typeof keyword === 'string' && KEYWORD.test(keyword) ? keyword : undefined
}

/** Where the extension should open what it finds: the three values of `chrome.omnibox.OnInputEnteredDisposition`. */
export const OMNIBOX_DISPOSITIONS = ['currentTab', 'newForegroundTab', 'newBackgroundTab'] as const
export type OmniboxDisposition = (typeof OMNIBOX_DISPOSITIONS)[number]

/** What is typed after the keyword is a few words, not a document. */
export const OMNIBOX_TEXT_MAX = 2000

export interface OmniboxRequest {
  extensionId: string
  text: string
  disposition: OmniboxDisposition
}

const EXTENSION_ID = /^[a-p]{32}$/

/** The request of the command bar as the main process reads it: exactly these three fields, of these shapes, or nothing. */
export function parseOmniboxRequest(raw: unknown): OmniboxRequest | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null
  const { extensionId, text, disposition, ...extra } = raw as Record<string, unknown>
  if (Object.keys(extra).length > 0) return null
  if (typeof extensionId !== 'string' || !EXTENSION_ID.test(extensionId)) return null
  if (typeof text !== 'string' || text.length > OMNIBOX_TEXT_MAX) return null
  if (typeof disposition !== 'string' || !(OMNIBOX_DISPOSITIONS as readonly string[]).includes(disposition)) return null
  return { extensionId, text, disposition: disposition as OmniboxDisposition }
}

/** The keyword and the text of what is typed in the bar: "gh react hooks" gives `gh` and `react hooks`. Null without a space after the first word. */
export function splitOmniboxInput(input: string): { keyword: string; text: string } | null {
  const match = /^(\S{1,30})\s([\s\S]*)$/.exec(input.trimStart())
  return match ? { keyword: match[1]!, text: match[2]!.slice(0, OMNIBOX_TEXT_MAX) } : null
}

/**
 * The extension a request is for, or the reason it is for none: the function is off, what is typed stays on this machine (a private window, or a private tab on screen), or
 * no extension that is on in this profile declared a keyword and has this id.
 */
export function omniboxTarget(on: boolean, isPrivate: boolean, profileId: string, extensions: readonly ExtensionInfo[], request: OmniboxRequest): ExtensionInfo | string {
  // The reasons are for the journal (browser-commands.ts writes them with console.warn), in English like the rest of it: the person sees none of them.
  if (!on) return 'extension keywords are off (Settings › Navigation and search)'
  if (isPrivate) return 'what is typed in a private window or over a private tab is told to no extension'
  const found = extensions.find((e) => e.id === request.extensionId && e.profileId === profileId && e.enabled)
  if (!found) return `${request.extensionId} is not on in this profile`
  return found.omniboxKeyword === undefined ? `${found.name} declared no keyword` : found
}

/** What the extension is told, in this order: input started (unless the typing already was), then entered. Rejects when the worker cannot be reached; `entered` is not sent then. */
export async function deliverOmnibox(deliver: (event: 'onInputStarted' | 'onInputEntered', args: unknown[]) => Promise<void>, request: OmniboxRequest, started?: Promise<void>): Promise<void> {
  await (started ?? deliver('onInputStarted', []))
  await deliver('onInputEntered', [request.text, request.disposition])
}

/** The most suggestions the bar lists for one text, and the longest line one of them shows. */
export const OMNIBOX_SUGGESTIONS_MAX = 6
const DESCRIPTION_MAX = 200

export interface OmniboxSuggestion {
  /** What the extension is handed back when the line is chosen. */
  content: string
  /** The line shown, as plain text. */
  description: string
}

/** What an extension proposes for one text. `defaultDescription` heads the list in place of the bar's own line (`setDefaultSuggestion`). */
export interface OmniboxAnswer {
  defaultDescription?: string
  suggestions: OmniboxSuggestion[]
}

export interface OmniboxInputRequest {
  extensionId: string
  text: string
}

/** The request of the bar for the suggestions of a text: exactly these two fields, of these shapes, or nothing. */
export function parseOmniboxInput(raw: unknown): OmniboxInputRequest | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null
  const { extensionId, text, ...extra } = raw as Record<string, unknown>
  if (Object.keys(extra).length > 0 || typeof extensionId !== 'string' || !EXTENSION_ID.test(extensionId)) return null
  return typeof text === 'string' && text.length <= OMNIBOX_TEXT_MAX ? { extensionId, text } : null
}

const ENTITIES: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" }

/**
 * The description of a suggestion as one line of plain text: the platform writes it as XML with `<url>`, `<match>` and `<dim>`, which the bar does
 * not style. No other markup is read: it stays as the text it is, and the bar never renders it.
 */
export function omniboxLine(description: string): string {
  return description
    .slice(0, DESCRIPTION_MAX * 10)
    .replace(/<\/?(?:url|match|dim)\s*\/?>/g, '')
    .replace(/&(lt|gt|amp|quot|apos);/g, (_, name: string) => ENTITIES[name]!)
    .replace(/[\p{Cc}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069\s]+/gu, ' ')
    .trim()
    .slice(0, DESCRIPTION_MAX)
}

/** What an extension hands to `suggest`: the entries that have a text to hand back, the first of each. */
export function parseOmniboxSuggestions(raw: unknown): OmniboxSuggestion[] {
  const kept = new Map<string, OmniboxSuggestion>()
  for (const entry of Array.isArray(raw) ? raw : []) {
    if (kept.size === OMNIBOX_SUGGESTIONS_MAX) break
    const { content, description } = (typeof entry === 'object' && entry !== null ? entry : {}) as Record<string, unknown>
    if (typeof content !== 'string' || content === '' || content.length > OMNIBOX_TEXT_MAX || kept.has(content)) continue
    kept.set(content, { content, description: (typeof description === 'string' && omniboxLine(description)) || omniboxLine(content) })
  }
  return [...kept.values()]
}
