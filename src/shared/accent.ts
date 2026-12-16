// The accent colour of the interface (« Mon Lucium »): six choices with a value for each scheme, and how the choice reaches a document. The values
// are written once more in renderer/accent.css (`:root[data-accent=…]`); accent.test.ts keeps the two equal and measures the contrasts.
//
// « Indigo » is the default and sets nothing: the interface keeps the accents it had (the fixed indigo of the new screens, and the hue of the space
// on the older ones). Any other choice takes the place of both.

import { t } from './i18n'

export const ACCENT_IDS = ['indigo', 'blue', 'teal', 'raspberry', 'amber', 'graphite'] as const
export type AccentId = (typeof ACCENT_IDS)[number]
export const DEFAULT_ACCENT: AccentId = 'indigo'

/** `light` carries white text, `dark` carries the dark ink of the dark scheme. */
export const ACCENT_COLORS: Record<AccentId, { light: string; dark: string }> = {
  indigo: { light: '#3619C7', dark: '#A193F8' },
  blue: { light: '#1D5FC2', dark: '#8AB8FF' },
  teal: { light: '#0A7468', dark: '#5FD4BF' },
  raspberry: { light: '#A8326E', dark: '#FF9CC8' },
  amber: { light: '#9A4A00', dark: '#FFB46B' },
  graphite: { light: '#4A4757', dark: '#C9C7D6' }
}

// Functions, not constants: the language is set after this module is loaded.
const NAMES: Record<AccentId, () => string> = {
  indigo: () => t('accent.indigo'),
  blue: () => t('accent.blue'),
  teal: () => t('accent.teal'),
  raspberry: () => t('accent.raspberry'),
  amber: () => t('accent.amber'),
  graphite: () => t('accent.graphite')
}
export const accentName = (id: AccentId): string => NAMES[id]()

export const isAccentId = (value: unknown): value is AccentId => (ACCENT_IDS as readonly unknown[]).includes(value)
export const cleanAccent = (value: unknown): AccentId => (isAccentId(value) ? value : DEFAULT_ACCENT)

/** The attribute of the root that renderer/accent.css reads. */
export const ACCENT_ATTRIBUTE = 'data-accent'

/** The part of an element this needs (a test gives it a recorder). */
export interface AccentHost {
  setAttribute(name: string, value: string): void
  removeAttribute(name: string): void
}

/** Puts the chosen accent on the root, and takes it off for the default. Idempotent: every snapshot calls it. */
export function applyAccent(root: AccentHost, value: unknown): void {
  const accent = cleanAccent(value)
  if (accent === DEFAULT_ACCENT) root.removeAttribute(ACCENT_ATTRIBUTE)
  else root.setAttribute(ACCENT_ATTRIBUTE, accent)
}
