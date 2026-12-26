// The layout bar under a split view of two panes: 30 / 70, 50 / 50, 70 / 30, "Échanger" and, while the setting that offers it is on,
// "Défilement synchronisé". What the bar shows and what each button does are decided here; the UI only draws the items and runs their actions.

import { t } from './i18n'
import { tabName, type SidebarState } from './model'
import type { SplitView } from './model'
import type { Action } from './sidebar'
import { hasSplitBar } from './split'

/** The share of the first pane of each ratio button: values of the popover (`SPLIT_RATIO_CHOICES`), so that both controls say the same thing. */
export const SPLIT_PRESETS = [1 / 3, 0.5, 0.7] as const

/** Two shares are the same preset when they are within half a percent (a drag never lands exactly on a preset). */
const PRESET_TOLERANCE = 0.005

export type SplitBarItem =
  | { kind: 'ratio'; first: number; pressed: boolean }
  | { kind: 'swap' }
  | { kind: 'sync'; pressed: boolean }

/**
 * The buttons of the bar of a split view, in order. None for a split view that has no bar (more than two panes). "Défilement synchronisé" is there
 * only while the setting "Défilement synchronisé des volets" is on (`scrollSync`); `synced` is whether this split view scrolls together now.
 */
export function splitBarItems(split: SplitView, options: { scrollSync: boolean; synced: boolean }): SplitBarItem[] {
  if (!hasSplitBar(split)) return []
  const first = split.ratios[0] ?? 0.5
  return [
    ...SPLIT_PRESETS.map((share): SplitBarItem => ({ kind: 'ratio', first: share, pressed: Math.abs(first - share) < PRESET_TOLERANCE })),
    { kind: 'swap' },
    ...(options.scrollSync ? [{ kind: 'sync', pressed: options.synced } satisfies SplitBarItem] : [])
  ]
}

/** The reducer action of a button. "Échanger" is the move of the first pane one place on: the two pages trade places and each keeps its size. "Défilement synchronisé" is not a state change of the sidebar (null). */
export function splitBarAction(split: SplitView, item: SplitBarItem): Action | null {
  if (!hasSplitBar(split)) return null
  if (item.kind === 'ratio') return { type: 'split/ratios', id: split.id, ratios: [item.first, 1 - item.first] }
  if (item.kind === 'swap') return { type: 'split/move', tabId: split.tabIds[0]!, direction: 1 }
  return null
}

/** "33 / 67": what a ratio button says. */
export const presetLabel = (first: number): string => `${Math.round(first * 100)} / ${100 - Math.round(first * 100)}`

/** The name of a closed pane in the notice: long titles are cut. */
const NOTICE_TITLE_MAX = 32
const clipTitle = (title: string): string => (title.length > NOTICE_TITLE_MAX ? `${title.slice(0, NOTICE_TITLE_MAX - 1).trimEnd()}…` : title)

/**
 * After a pane left its split view: the notice the sidebar shows ("Volet « X » fermé") and the action of its "Annuler", which puts the
 * split view back as it was (same panes, same order, same shares). Null when the action was not the closing of a pane, or changed nothing.
 */
export function paneClosedUndo(before: SidebarState, after: SidebarState, action: Action): { notice: string; undo: Action } | null {
  if (action.type !== 'split/remove') return null
  const split = before.splits.find((sp) => sp.tabIds.includes(action.tabId))
  const tab = before.tabs.find((candidate) => candidate.id === action.tabId)
  if (!split || !tab) return null
  const now = after.splits.find((sp) => sp.id === split.id)
  // Nothing happened when the tab is still in the split view it was in.
  if (now?.tabIds.includes(tab.id)) return null
  return { notice: t('split-bar.volet-title-ferme', { title: clipTitle(tabName(tab)) }), undo: { type: 'split/restore', split } }
}

/**
 * The popover of proportions of a split view of two (SPEC § 18.5): a segmented choice 33/67 · 50/50 · 60/40 · 70/30 (the share of the first pane)
 * and « Inverser les côtés ». It opens from the divider, by a double click or by Enter; a split view of more panes has none.
 */
export const SPLIT_RATIO_CHOICES = [
  { value: 'third', first: 1 / 3, label: '33/67' },
  { value: 'half', first: 0.5, label: '50/50' },
  { value: 'sixty', first: 0.6, label: '60/40' },
  { value: 'seventy', first: 0.7, label: '70/30' }
] as const

export type SplitRatioChoice = (typeof SPLIT_RATIO_CHOICES)[number]['value']

/** Whether a split view offers the popover: the one of two panes, the same as has the layout bar. */
export const hasRatioPicker = (split: Pick<SplitView, 'tabIds'>): boolean => hasSplitBar(split)

/** The choice the shares of the split view are on now, or null when a drag left them between two. */
export function ratioChoiceOf(split: SplitView): SplitRatioChoice | null {
  if (!hasRatioPicker(split)) return null
  const first = split.ratios[0] ?? 0.5
  return SPLIT_RATIO_CHOICES.find((choice) => Math.abs(first - choice.first) < PRESET_TOLERANCE)?.value ?? null
}

/** The reducer action of a choice of the popover; null for a split view that has no popover or a choice that does not exist. */
export function ratioChoiceAction(split: SplitView, value: string): Action | null {
  const choice = SPLIT_RATIO_CHOICES.find((candidate) => candidate.value === value)
  if (!choice || !hasRatioPicker(split)) return null
  return { type: 'split/ratios', id: split.id, ratios: [choice.first, 1 - choice.first] }
}

/** « Inverser les côtés »: the two pages trade places, as the « Échanger » of the layout bar. */
export const swapSidesAction = (split: SplitView): Action | null => splitBarAction(split, { kind: 'swap' })

/**
 * Whether a key pressed on the divider of a split view opens the popover: Enter, alone, on the divider of a split view of two. Anywhere else Enter keeps
 * sharing the two neighbours equally (shared/split.ts, `dividerKeyRatios`).
 */
export const opensRatioPicker = (split: Pick<SplitView, 'tabIds'>, key: string, modified: boolean): boolean => key === 'Enter' && !modified && hasRatioPicker(split)

/** The bubble shown while the divider of a split view of two is dragged: « 62 / 38 ». Null for more panes. */
export const dragShareLabel = (split: Pick<SplitView, 'tabIds' | 'ratios'>): string | null => (hasRatioPicker(split) ? presetLabel(split.ratios[0] ?? 0.5) : null)

/** The length of the handle of a divider (4 × 24 px, SPEC § 18.5): the popover hangs from it, not from the whole height of the divider. */
const HANDLE_LENGTH = 24

/**
 * What the popover of proportions hangs from: the handle in the middle of the divider, in window coordinates (`rect` is the divider's). Side by
 * side the divider is a column and its handle a 24 px stretch of it; stacked, a row.
 */
export function ratioPickerAnchor(rect: { x: number; y: number; width: number; height: number }, orientation: SplitView['orientation']): { x: number; y: number; width: number; height: number } {
  if (orientation === 'horizontal') return { x: rect.x, y: rect.y + rect.height / 2 - HANDLE_LENGTH / 2, width: rect.width, height: HANDLE_LENGTH }
  return { x: rect.x + rect.width / 2 - HANDLE_LENGTH / 2, y: rect.y, width: HANDLE_LENGTH, height: rect.height }
}
