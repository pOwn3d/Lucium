/// <reference types="vite/client" />
import { useSyncExternalStore } from 'react'
import './accent.css'
import type { LuciumApi, UiSnapshot } from '@shared/ipc'
import { applyAccessibility, applyIconSize } from '@shared/accessibility'
import { applyDensityShape } from '@shared/density'
import { applyDifferentiate } from '@shared/differentiate'
import { applyScrollBars } from '@shared/scroll-bars'
import { applyAccent } from '@shared/accent'
import { followLanguage, loadDefaultLanguage, loadLanguageOf } from './document-language'
import { isCatalogueLoaded, resolveLanguage, setKeyPlatform } from '@shared/i18n'
import { platformOf } from '@shared/platform'
import { markPlatform } from './window-controls'

declare global {
  interface Window {
    lucium: LuciumApi
  }
}

export const api = (): LuciumApi => window.lucium

/**
 * The snapshot of this document, shared by every view that draws it: one listener and at most one read of the state for the whole document, where
 * each view used to ask the main process for its own copy of the state (`getSnapshot`) and to receive its own copy of every snapshot sent.
 */
const views = new Set<() => void>()
let current: UiSnapshot | null = null
let followers = 0
let stopListening: (() => void) | null = null
let firstRead: Promise<void> | null = null
/** The bridge listened to. A document has one; the tests of the interface give each view they mount a bridge of its own, with its own state. */
let source: LuciumApi | null = null

/** The snapshot waiting for the catalogue of its language, and the number of the last one received: only the latest is shown. */
let received = 0
let delivering: Promise<void> = Promise.resolve()
/** True while a snapshot waits for its catalogue: what is drawn now would be drawn in the language the view had before. */
let languagePending = false

function deliver(snapshot: UiSnapshot): void {
  current = snapshot
  for (const view of [...views]) view()
}

/** A snapshot is shown once the catalogue of its language is loaded: at once when it is, which is every time but the first and a change of language. */
function publish(snapshot: UiSnapshot): void {
  const number = ++received
  if (isCatalogueLoaded(resolveLanguage(snapshot.state.settings, navigator.language))) return deliver(snapshot)
  languagePending = true
  delivering = loadLanguageOf(snapshot.state.settings, navigator.language).then(() => {
    // A catalogue that did not load leaves the language the view has: the snapshot is drawn all the same.
    if (number === received) {
      languagePending = false
      deliver(snapshot)
    }
  })
}

/** Null when the language of the last snapshot is in place; else what to wait for before drawing anything that reads texts (the layer of panels). */
export function languageWait(): Promise<void> | null {
  return languagePending ? delivering : null
}

/**
 * Before the first frame of a surface (root.tsx): reads the state once, as the views will, and leaves the catalogue of its language loaded and set.
 * A state that cannot be read leaves the language of origin, loaded.
 */
export async function bootLanguage(): Promise<void> {
  // Kept for the life of the document: the views mounted next draw what was just read.
  followSnapshots()
  readFirst()
  await firstRead
  await delivering
  if (current) followLanguage(document.documentElement, current.state.settings, navigator.language)
  await loadDefaultLanguage()
}

function listen(): void {
  const bridge = api()
  if (source !== bridge) {
    stopListening?.()
    stopListening = null
    current = null
    firstRead = null
    source = bridge
  }
  stopListening ??= bridge.onSnapshot(publish)
}

/** Asks for the state once, when no snapshot is known yet; a snapshot pushed in the meantime is newer, so the answer is then dropped. */
function readFirst(): void {
  if (current !== null || firstRead !== null) return
  const before = received
  const read: Promise<void> = api()
    .getSnapshot()
    .then((first) => {
      if (firstRead === read && current === null && received === before && first) publish(first)
    })
    // The views then wait for the next state the main process publishes; the cause is written, not lost in an unhandled rejection.
    .catch((error: unknown) => console.warn('[ui] the first state could not be read:', error))
    .finally(() => {
      if (firstRead === read) firstRead = null
    })
  firstRead = read
}

/**
 * Stops listening once nothing draws or keeps the snapshot, and forgets it: a view mounted later reads the state again instead of drawing an old
 * one. Checked a moment later, so that a view unmounted and mounted again at once (React's strict mode does it) keeps what it drew.
 */
function release(): void {
  queueMicrotask(() => {
    if (views.size > 0 || followers > 0 || stopListening === null) return
    stopListening()
    stopListening = null
    source = null
    current = null
    firstRead = null
  })
}

function subscribe(view: () => void): () => void {
  views.add(view)
  listen()
  readFirst()
  return () => {
    views.delete(view)
    release()
  }
}

const currentSnapshot = (): UiSnapshot | null => current

/**
 * Keeps the last snapshot the main process sends to this document, for the views mounted afterwards: they draw it from their first frame instead
 * of nothing until their own read of the state comes back. The layer of panels needs it: it mounts a panel at each request and none while it is
 * closed, and the state it missed meanwhile is sent just before the request, when no view of it is there to hear it. A popover placed from the
 * state (the downloads of a window whose sidebar is at the right) was first drawn where the default layout puts it. Answers the way to stop.
 */
export function followSnapshots(): () => void {
  followers += 1
  listen()
  let stopped = false
  return () => {
    if (stopped) return
    stopped = true
    followers -= 1
    release()
  }
}

const currentIconRetries = (): number => current?.iconRetries ?? 0

/** `UiSnapshot.iconRetries` alone: an icon of a row is drawn again only when this number changes, not at every snapshot. */
export function useIconRetries(): number {
  return useSyncExternalStore(subscribe, currentIconRetries, currentIconRetries)
}

/** Latest snapshot pushed by the main process: the one this document keeps, else `null` until the first one arrives. */
export function useSnapshot(): UiSnapshot | null {
  // A view rendered to markup alone (the tests of the interface) draws what the document keeps, as on its first frame.
  const snapshot = useSyncExternalStore(subscribe, currentSnapshot, currentSnapshot)
  // The language of the interface follows the settings of the snapshot being drawn. It is set while rendering, before the texts below are read, and
  // every view that draws a snapshot sets the same one, so it is idempotent; a change reaches every view because a snapshot re-renders them all.
  if (snapshot) {
    followLanguage(document.documentElement, snapshot.state.settings, navigator.language)
    // The keys named inside the sentences are those of the system the window runs on (shared/key-words.ts), set with the language for the same reason.
    setKeyPlatform(platformOf(snapshot.platform))
    // The room kept for the traffic lights is macOS's alone: the stylesheets read the system from the root.
    markPlatform(document.documentElement, platformOf(snapshot.platform))
    // The preferences the user forces (Réglages › Apparence › Accessibilité) are attributes of the root, on every surface that draws a snapshot.
    applyAccessibility(document.documentElement, snapshot.state.settings)
    // The accent chosen in « Mon Lucium » (`data-accent`, read by accent.css); nothing for the default.
    applyAccent(document.documentElement, snapshot.state.settings.accentColor)
    // « Taille de l’interface » above 125 %: the icons go from 16 to 20 px (`data-icons`, read by ui-tokens.css).
    applyIconSize(document.documentElement, snapshot.state.settings.uiScale)
    // Density and shape (`data-density`, `data-shape`, read by density-shape.css); nothing for the defaults.
    applyDensityShape(document.documentElement, snapshot.state.settings)
    // « Toujours afficher les barres de défilement » (macOS): the lists that hide their bar draw it (the stylesheets read `:root[data-scrollbars]`).
    applyScrollBars(document.documentElement, snapshot.scrollBarsAlways === true)
    // macOS « Différencier sans la couleur » (`data-differentiate`, read by the sheets of the states told by a colour).
    applyDifferentiate(document.documentElement, snapshot.differentiate === true)
  }
  return snapshot
}
