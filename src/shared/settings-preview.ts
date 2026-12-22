// The card « Aperçu en direct » of « Mon Lucium »: a schematic window, 300 x 118, drawn with the settings as they are now and the colour of the space on
// screen, that changes with them. This file says what the window looks like (which bar, on which side, in which scheme, how tight, with which buttons) and
// how a screen reader says it; the renderer (renderer/LivePreview.tsx) draws it. It holds the settings that change the frame of the window: the bars, the
// scheme, the size of the interface, the border and the opacity of the window, the hairline of the page, and the reload buttons of the sidebar.

import { isCompact } from './compact'
import { t } from './i18n'
import type { Settings } from './model'
import type { Appearance } from './theme'
import { uiFactor } from './ui-scale'
import { windowOpacity } from './window-look'

/** What of the settings the preview looks at. */
export type PreviewLook = Pick<
  Settings,
  'sidebarRight' | 'sidebarVisible' | 'showToolbar' | 'compactMode' | 'interfaceAppearance' | 'uiScale' | 'windowBorder' | 'windowVibrancy' | 'sidebarOpacity' | 'cardOutline' | 'showReloadAllButton' | 'density' | 'shape'
>

/**
 * The window of the thumbnail. `sidebar`: the full bar (44 px of the 168), the thin strip a compact window keeps at its edge (12 px), or none (the bar is
 * hidden). `toolbar`: the bar of the address. `rows`: the height of a row of the sidebar, 4 px, or 3 px in a compact window. `scheme`: the one the
 * window on screen is forced to (by the space, else by the interface), or `auto` to follow the system. `scale`: the size of the interface (1 to 2). `border`: the border of the window around the page, in px of
 * the real window. `opacity`: how opaque the window background is, in percent (100 until a material is chosen). `outline`: the hairline around the page. `reload`: the two
 * reload buttons in the header of the sidebar.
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
  reload: boolean
  density: PreviewLook['density']
  shape: PreviewLook['shape']
}

/** `space`: the appearance of the space on screen, which wins over the interface setting when it is not « Automatique » (as in the window: resolveAppearance). */
export function previewModel(look: PreviewLook, space: Appearance = 'auto'): PreviewModel {
  const compact = isCompact(look)
  return {
    side: look.sidebarRight ? 'right' : 'left',
    // A compact window has both bars away; the thumbnail keeps the strip at the edge where the sidebar comes back from.
    sidebar: compact ? 'strip' : look.sidebarVisible ? 'full' : 'none',
    toolbar: look.showToolbar,
    rows: compact ? 3 : 4,
    scheme: space === 'auto' ? look.interfaceAppearance : space,
    scale: uiFactor(look.uiScale),
    border: look.windowBorder,
    opacity: Math.round(windowOpacity(look) * 100),
    outline: look.cardOutline,
    reload: look.showReloadAllButton,
    density: look.density,
    shape: look.shape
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
