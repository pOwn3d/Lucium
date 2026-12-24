// « Traduire du texte… » and « Traduire le texte de l'image » / « Traduire une zone… »: what their interfaces may ask the main process, and what it answers.
// The text goes to the local engines of the page translation (main/translate/controller.ts) and nowhere else; none of it is kept, written or logged.

import { isLanguageCode } from './translate-local'

/** The most characters one translation of typed or recognised text takes (the same as « Traduire la sélection »). */
export const TEXT_MAX_CHARS = 5000
/** How long after the last key stroke the typed text is translated. */
export const TEXT_DEBOUNCE_MS = 400
/** The smallest side of a zone worth reading, in the CSS pixels of the interface. */
export const ZONE_MIN_SIDE = 8

/** A source language left to the text to tell. */
export const AUTO = 'auto'

export interface Zone {
  x: number
  y: number
  width: number
  height: number
}

export type TextTranslateRequest =
  | { action: 'text'; text: string; from: string; to: string }
  | { action: 'install'; from: string; to: string }
  | { action: 'cancel-install' }
  /** The window reads what it was opened with: the selected text, and whether it may replace it. */
  | { action: 'context' }
  | { action: 'replace'; text: string }
  | { action: 'pin'; on: boolean }
  /** « Langues installées… » : Settings, at the translation. */
  | { action: 'languages' }
  | { action: 'open-window' }
  /** A zone drawn over the page to be read and translated (window coordinates). */
  | { action: 'zone'; rect: Zone }
  /** « Choisir une autre zone ». */
  | { action: 'another-zone' }
  /** The panel of an image or a zone: what was read. */
  | { action: 'image' }
  | { action: 'image-translate'; from: string; to: string }
  /** The translation laid over the page, shown or hidden (« Traduit » / « Original »). */
  | { action: 'image-show'; translated: boolean }
  | { action: 'image-close' }

export type TextTranslation =
  | { ok: true; text: string; from: string; to: string }
  /** `missing`: the pairs that have no model yet, which « Installer » downloads. */
  | { ok: false; message: string; missing?: Array<[string, string]> }

export interface TextWindowContext {
  source: string
  canReplace: boolean
  /** The selection was longer than one translation takes: only its beginning is in `source`. */
  truncated?: boolean
  /** The language to translate into. */
  target: string
  pinned: boolean
}

/** What a translation was asked for. */
export interface TextAsked {
  text: string
  from: string
  to: string
}

/** Whether the translation on screen is that of what is typed now: « Remplacer dans la page » writes no other. */
export const answers = (asked: TextAsked | null, now: TextAsked): boolean => asked !== null && asked.text === now.text && asked.from === now.from && asked.to === now.to

/** What the panel of an image or a zone shows. */
export interface ImageTextView {
  /** `reading`: the system is reading the picture; `empty`: it found no text; `failed`: it could not read (`message` says why). */
  state: 'reading' | 'ready' | 'empty' | 'failed'
  message: string
  recognized: string
  translation: TextTranslation | null
  /** The language to translate into. */
  target: string
  /** Whether the translation is laid over the page (false: the page could not be drawn on, only the panel shows it). */
  overlaid: boolean
}

export type TextTranslateReply = TextTranslation | TextWindowContext | ImageTextView | { ok: boolean; message?: string } | null

const isZone = (value: unknown): value is Zone => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const r = value as Record<string, unknown>
  return Object.keys(r).sort().join() === 'height,width,x,y' && Object.values(r).every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 100_000) && (r['width'] as number) >= ZONE_MIN_SIDE && (r['height'] as number) >= ZONE_MIN_SIDE
}

/** A request from an interface, checked: anything that is not exactly one of the above is refused. */
export function parseTextTranslateRequest(raw: unknown): TextTranslateRequest | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  const only = (...keys: string[]): boolean => Object.keys(r).sort().join() === ['action', ...keys].sort().join()
  const text = (value: unknown): value is string => typeof value === 'string' && value.length <= TEXT_MAX_CHARS
  const pair = (from: unknown, to: unknown): boolean => isLanguageCode(to) && (from === AUTO || (isLanguageCode(from) && from !== to))
  switch (r['action']) {
    case 'text':
      return only('text', 'from', 'to') && text(r['text']) && pair(r['from'], r['to']) ? { action: 'text', text: r['text'], from: r['from'] as string, to: r['to'] as string } : null
    case 'install':
      return only('from', 'to') && isLanguageCode(r['from']) && isLanguageCode(r['to']) && r['from'] !== r['to'] ? { action: 'install', from: r['from'], to: r['to'] } : null
    case 'image-translate':
      return only('from', 'to') && pair(r['from'], r['to']) ? { action: 'image-translate', from: r['from'] as string, to: r['to'] as string } : null
    case 'replace':
      return only('text') && text(r['text']) && r['text'] !== '' ? { action: 'replace', text: r['text'] } : null
    case 'pin':
      return only('on') && typeof r['on'] === 'boolean' ? { action: 'pin', on: r['on'] } : null
    case 'image-show':
      return only('translated') && typeof r['translated'] === 'boolean' ? { action: 'image-show', translated: r['translated'] } : null
    case 'zone':
      return only('rect') && isZone(r['rect']) ? { action: 'zone', rect: r['rect'] } : null
    case 'cancel-install':
    case 'context':
    case 'languages':
    case 'open-window':
    case 'another-zone':
    case 'image':
    case 'image-close':
      return only() ? ({ action: r['action'] } as TextTranslateRequest) : null
    default:
      return null
  }
}
