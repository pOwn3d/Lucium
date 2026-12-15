// The pictograms of the pages of the Settings sidebar: the icon family of the handoff (§ 3), 1.5 px stroke.

import type { CategoryIcon } from '@shared/settings-catalog'
import { SizedIcon } from './ui/SizedIcon'

const NAMES: Record<CategoryIcon, string> = {
  home: 'home',
  palette: 'palette',
  tab: 'tab',
  shield: 'shield',
  download: 'download',
  puzzle: 'puzzle',
  person: 'user',
  search: 'search',
  keyboard: 'keyboard',
  sparkle: 'sparkle',
  info: 'info'
}

/** The pictogram of a category, as drawn in the sidebar (16 px). */
export function CategoryGlyph({ icon, size = 16 }: { icon: CategoryIcon; size?: number }) {
  return <SizedIcon name={NAMES[icon]} size={size} />
}
