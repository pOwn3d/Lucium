// The card « Aperçu en direct » of the Settings (design handoff § 18.9): a schematic window, 168 x 96, drawn with the settings as they are now, that changes
// with each one. This file says what the window looks like (which bar, on which side, in which scheme, how tight) and how a screen reader says it; the
// renderer (renderer/LivePreview.tsx) draws it. The colour of the space is not in it: the thumbnail takes it from the interface (the settings window has no
// space). Every other visual setting of the Settings is: the bars, the scheme, the size of the interface, the border and the opacity of the window, the
// hairline of the page, and the card of the command bar (its size, its shape, its width in percent). A setting that is drawn nowhere here is a card that
// lies, since the card says « the window changes with each setting of this page ».

import { barBoxFor } from './command-bar-box'
import { isCompact } from './compact'
import { t } from './i18n'
import type { Settings } from './model'
import { uiFactor } from './ui-scale'
import { windowOpacity } from './window-look'

/** What of the settings the preview looks at. */
export type PreviewLook = Pick<
  Settings,
  'sidebarRight' | 'sidebarVisible' | 'showToolbar' | 'compactMode' | 'interfaceAppearance' | 'uiScale' | 'windowBorder' | 'windowVibrancy' | 'sidebarOpacity' | 'cardOutline' | 'commandBarSize' | 'commandBarShape' | 'commandBarWidthPercent'
>

/** The window the card of the command bar is measured against: a laptop screen, whose width and height the thumbnail shrinks to 168 x 96. */
const REFERENCE_WINDOW = { width: 1280, height: 800 } as const
/** The height of the field of the command bar, above its list (unscaled px of the style sheet). */
const BAR_FIELD_HEIGHT = 56

/**
 * The window of the thumbnail. `sidebar`: the full bar (44 px of the 168), the thin strip a compact window keeps at its edge (12 px), or none (the bar is
 * hidden). `toolbar`: the bar of the address. `rows`: the height of a row of the sidebar, 4 px, or 3 px in a compact window. `scheme`: the one the
 * interface is forced to, or `auto` to follow the system. `scale`: the size of the interface (1 to 2). `border`: the border of the window around the page, in px of
 * the real window. `opacity`: how opaque the window background is, in percent (100 until a material is chosen). `outline`: the hairline around the page. `bar`: the card
 * of the command bar, as a share (percent) of the width and of the height of the window.
 */
export interface PreviewModel {
  side: 'left' | 'right'
  sidebar: 'full' | 'strip' | 'none'
  toolbar: boolean
  rows: 3 | 4
  scheme: 'auto' | 'light' | 'dark'
  scale: number
  border: number
  opacity: number
  outline: boolean
  bar: { width: number; height: number }
}

/** The card of the command bar as the bar draws it, in percent of the reference window: the width of the share or of the size chosen, and the field plus the list. */
function previewBar(look: PreviewLook): PreviewModel['bar'] {
  const box = barBoxFor(look.commandBarSize, look.commandBarShape, look.commandBarWidthPercent, REFERENCE_WINDOW.width)
  const height = BAR_FIELD_HEIGHT * box.scale + box.list * box.scale
  return {
    width: Math.round(Math.min(100, (box.width / REFERENCE_WINDOW.width) * 100)),
    height: Math.round(Math.min(90, (height / REFERENCE_WINDOW.height) * 100))
  }
}

export function previewModel(look: PreviewLook): PreviewModel {
  const compact = isCompact(look)
  return {
    side: look.sidebarRight ? 'right' : 'left',
    // A compact window has both bars away; the thumbnail keeps the strip at the edge where the sidebar comes back from.
    sidebar: compact ? 'strip' : look.sidebarVisible ? 'full' : 'none',
    toolbar: look.showToolbar,
    rows: compact ? 3 : 4,
    scheme: look.interfaceAppearance,
    scale: uiFactor(look.uiScale),
    border: look.windowBorder,
    opacity: Math.round(windowOpacity(look) * 100),
    outline: look.cardOutline,
    bar: previewBar(look)
  }
}

/** « Aperçu : barre à gauche, thème sombre, mode compact »: the words a screen reader says in place of the picture, each part a whole phrase. */
export function previewDescription(model: PreviewModel): string {
  const parts = [
    model.sidebar === 'none' ? t('settings.apercu-barre-masquee') : model.side === 'right' ? t('settings.apercu-barre-droite') : t('settings.apercu-barre-gauche'),
    model.scheme === 'dark' ? t('settings.apercu-theme-sombre') : model.scheme === 'light' ? t('settings.apercu-theme-clair') : t('settings.apercu-theme-auto'),
    // A compact window has no toolbar by its nature: « mode compact » says it.
    ...(model.toolbar || model.rows === 3 ? [] : [t('settings.apercu-sans-barre-d-outils')]),
    ...(model.rows === 3 ? [t('settings.apercu-mode-compact')] : [])
  ]
  return t('settings.apercu-description', { details: parts.join(', ') })
}
