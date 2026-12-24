// The essential shortcuts (Help > Essential Keyboard Shortcuts): six cards that show the key in force and light up when it is pressed.
// Pure: the keys come from the bindings in force, so a card never says a key that is no longer the one.

import { acceleratorMatches, effectiveAccelerator, formatAccelerator, secondAccelerator, type KeyBindings, type KeyEventLike, type KeyLayout } from './keybindings'
import type { PlatformId } from './platform'
import type { Settings } from './model'
import type { MessageKey } from './i18n'

/** The six of the sheet, in the order it shows them. */
export const ESSENTIAL_SHORTCUTS: ReadonlyArray<{ id: string; label: MessageKey }> = [
  { id: 'newTab', label: 'essentials.barre-de-commandes' },
  { id: 'recentTab', label: 'essentials.onglet-d-avant' },
  { id: 'nextSpace', label: 'essentials.espace-suivant' },
  { id: 'closeTab', label: 'essentials.archiver' },
  { id: 'toggleSidebar', label: 'essentials.masquer' },
  { id: 'newLittleArc', label: 'essentials.mini' }
]

export interface EssentialCard {
  id: string
  label: MessageKey
  /** The key as drawn, or null when the command has none in force. */
  keys: string | null
  /** Every press that runs the command (the key, and the second one when it has one). */
  accelerators: string[]
  /** The function behind the key is switched off: the card says so. */
  off: boolean
}

export function essentialCards(bindings: KeyBindings | undefined, settings: Pick<Settings, 'tabCycleRecent'>, platform: PlatformId): EssentialCard[] {
  return ESSENTIAL_SHORTCUTS.map(({ id, label }) => {
    const first = effectiveAccelerator(id, bindings, platform)
    const second = secondAccelerator(id, bindings, platform)
    return {
      id,
      label,
      keys: first ? formatAccelerator(first, platform) : null,
      accelerators: [first, second].filter((a): a is string => !!a),
      off: id === 'recentTab' && !settings.tabCycleRecent
    }
  })
}

/** The card whose key this press is, or null. */
export function essentialPressed(cards: readonly EssentialCard[], event: KeyEventLike, platform: PlatformId, layout?: KeyLayout): string | null {
  return cards.find((card) => card.accelerators.some((accelerator) => acceleratorMatches(accelerator, event, layout, platform)))?.id ?? null
}
