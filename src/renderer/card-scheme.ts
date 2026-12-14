// The appearance of the three cards drawn over a page (command bar, site control center, downloads popover): their fill is computed in
// TypeScript (cardSurface, popoverSurface), so the component that asks for it also says which tokens are read on it.

import type { Scheme } from '@shared/design-tokens'
import { isGuestSurface, isPrivateSurface } from '@shared/ipc'
import { useSystemDark } from './system-dark'

/** Follows the appearance of Lucium; a private window keeps its dark identity (privateTheme) whatever the system says. */
export function useCardScheme(): Scheme {
  const dark = useSystemDark()
  const search = window.location?.search ?? ''
  return dark || (isPrivateSurface(search) && !isGuestSurface(search)) ? 'dark' : 'light'
}
