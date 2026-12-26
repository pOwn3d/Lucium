// The line icons of the rows of the command bar, one for each kind of answer. In a module of their own: the search of the tabs draws
// three of them, and does not have to load the whole command bar for that.

import type { ReactNode } from 'react'
import type { Candidate } from '@shared/command-bar'
import { Icon } from './ui/Icon'

/** Line icons of the command bar: the family of the handoff (§ 3), 16 px, the text colour. */
export const glyph = (name: string) => (
  <span className="result-icon">
    <Icon name={name} />
  </span>
)
export const ICONS: Record<Candidate['kind'], ReactNode> = {
  open: glyph('globe'),
  history: glyph('history'),
  tab: glyph('tab'),
  window: glyph('window'),
  archived: glyph('archive'),
  workview: glyph('work-view'),
  session: glyph('library'),
  readlater: glyph('bookmark'),
  bookmark: glyph('star'),
  'site-search': glyph('search'),
  suggestion: glyph('search'),
  action: glyph('bolt'),
  extension: glyph('puzzle'),
  omnibox: glyph('puzzle'),
  extpage: glyph('puzzle'),
  pane: glyph('sliders'),
  internal: glyph('sliders'),
  webpanel: glyph('sidebar-right'),
  container: glyph('container'),
  calc: glyph('calculator'),
  convert: glyph('calculator'),
  // The emoji of the space is drawn in a tile (see `lead`), these two have no line icon.
  space: null,
  more: null,
  move: null
}
