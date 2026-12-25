// « Fonctions en option », what the long page does to stay short (design handoff § 8.4 and § 18.10): each theme is a section that folds, only the first is
// open at first and what a person opened or closed is kept; a text typed in « Filtrer les fonctions » or a cost tag chosen keeps the lines that answer
// it, opens every section that has one and leaves the others out; a line says its cost with tags (« Mémoire », « Réseau »…), not with a sentence.
// Pure: the page (renderer/FeaturesPage.tsx) draws it and the window keeps the state.

import { featureById, type Feature, type FeatureCost, type FeatureId } from './features'
import { CATALOGUE_FEATURES } from './settings-catalog'
import { settingShown } from './settings-platform'
import { matchesWords, queryWords } from './settings-search'

/** The features the page lists on this system, in its order: one whose setting does nothing here has no line and is not counted. */
export const listedFeatures = (platform: unknown): FeatureId[] => CATALOGUE_FEATURES.filter((id) => settingShown(featureById(id).key, platform))

/** The key under which the renderer keeps which sections a person opened or closed. */
export const FEATURES_FOLD_KEY = 'lucium.features-fold'

/** What a person left open (`true`) or closed (`false`), by theme: a theme absent from it follows the default (the first one is open). */
export type SectionFold = Readonly<Record<string, boolean>>

/**
 * The state kept under `FEATURES_FOLD_KEY`, read back: only the themes the page has, only booleans. A text that is not JSON, or not an object (a file
 * edited by hand, an older build), gives the default; nothing else a stored value says is believed.
 */
export function parseSectionFold(raw: string | null, themes: readonly string[]): SectionFold {
  if (raw === null) return {}
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch (error) {
    console.warn('[features] the folded sections cannot be read, every section starts at its default:', error)
    return {}
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {}
  const kept: Record<string, boolean> = {}
  for (const theme of themes) {
    const open = (value as Record<string, unknown>)[theme]
    if (typeof open === 'boolean') kept[theme] = open
  }
  return kept
}

/** The state written for `FEATURES_FOLD_KEY`. */
export const serializeSectionFold = (fold: SectionFold): string => JSON.stringify(fold)

/**
 * Whether the section of a theme is open: always while the lines are filtered (`filtering`: every section that has a line left must show it), else as
 * the person left it, else open only for the first theme.
 */
export function sectionOpen(fold: SectionFold, theme: string, index: number, filtering: boolean): boolean {
  if (filtering) return true
  return fold[theme] ?? index === 0
}

/** The costs a tag says, in the order of the tags (design handoff § 8.4). `none` is « Sans coût »: the tag a feature that costs nothing carries. */
export const COST_TAGS = ['free', 'memory', 'network', 'disk', 'timer', 'program', 'events'] as const
export type CostTag = (typeof COST_TAGS)[number]

const TAG_OF: Readonly<Record<FeatureCost, CostTag>> = { none: 'free', memory: 'memory', network: 'network', disk: 'disk', timer: 'timer', process: 'program', listeners: 'events' }

/** The tags of a feature, in the order of `COST_TAGS` and each once. */
export function costTagsOf(feature: Pick<Feature, 'cost'>): CostTag[] {
  const tags = new Set(feature.cost.map((cost) => TAG_OF[cost]))
  return COST_TAGS.filter((tag) => tags.has(tag))
}

/** What the lines are filtered by: a text, and a cost tag. */
export interface FeatureView {
  query: string
  cost: CostTag | null
}

export const DEFAULT_FEATURE_VIEW: FeatureView = { query: '', cost: null }

/** Whether the lines are filtered at all. */
export const isFiltered = (view: FeatureView): boolean => queryWords(view.query).length > 0 || view.cost !== null

/**
 * Whether a line stays under a view: its name, its line, its whole description or its category-given words hold every word typed (each at the start of
 * a word of it, as the search of the window reads), and it carries the cost tag chosen. `texts`: what the line says.
 */
export function viewKeeps(view: FeatureView, feature: Pick<Feature, 'cost'>, texts: readonly string[]): boolean {
  if (view.cost !== null && !costTagsOf(feature).includes(view.cost)) return false
  const words = queryWords(view.query)
  return words.length === 0 || matchesWords(texts.join(' '), words)
}
