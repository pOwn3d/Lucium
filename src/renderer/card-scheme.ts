// The appearance of what is drawn over a page (command bar, sheets, popovers, menus, site panel): it is the one of the window, never a third one.
// A space can force light or dark (its theme); otherwise the window follows the appearance of Lucium (nativeTheme, read from the system query).
// Only the Settings window follows the application alone: it belongs to no space and does not use this file (SPEC § 20.1).

import { useEffect } from 'react'
import type { Scheme } from '@shared/design-tokens'
import { isGuestSurface, isPrivateSurface } from '@shared/ipc'
import { resolveAppearance, type SpaceTheme } from '@shared/theme'
import { useSnapshot } from './api'
import { useSystemDark } from './system-dark'

/**
 * The scheme of a window: the theme of the space it shows when that space has an appearance of its own, else the application's. A private window
 * keeps its dark identity (privateTheme) whatever the system says.
 */
export function windowScheme(input: { systemDark: boolean; theme?: Pick<SpaceTheme, 'appearance'> | undefined; search: string }): Scheme {
  if (isPrivateSurface(input.search) && !isGuestSurface(input.search)) return 'dark'
  return input.theme ? resolveAppearance(input.theme as SpaceTheme, input.systemDark) : input.systemDark ? 'dark' : 'light'
}

/** The scheme of the window this layer belongs to: its active space's appearance, else the application's. */
export function useCardScheme(): Scheme {
  const systemDark = useSystemDark()
  const snapshot = useSnapshot()
  const space = snapshot?.state.spaces.find((s) => s.id === snapshot.state.activeSpaceId)
  return windowScheme({ systemDark, theme: space?.theme, search: window.location?.search ?? '' })
}

/**
 * Says the scheme of the window on the root of a floating surface (`data-theme`, which tokens.css turns into `color-scheme`): every token read in the
 * layer then resolves for the window, not for the application, so that a sheet opened over a dark space is dark in a light application.
 */
export function useWindowScheme(): Scheme {
  const scheme = useCardScheme()
  useEffect(() => {
    document.documentElement.dataset.theme = scheme
  }, [scheme])
  return scheme
}
