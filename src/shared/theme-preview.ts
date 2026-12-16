// The theme looked at in the theme panel: put on its space in the snapshot the interface draws, and nowhere else. The state is not written, so
// closing the panel, locking or shutting the window leaves the saved theme. The theme that is saved travels beside it, for the panel.

import type { UiSnapshot } from './ipc'
import type { SpaceTheme } from './theme'

export interface ThemePreview {
  spaceId: string
  theme: SpaceTheme
}

export function withThemePreview(snapshot: UiSnapshot, preview: ThemePreview | null): UiSnapshot {
  const space = preview && snapshot.state.spaces.find((candidate) => candidate.id === preview.spaceId)
  if (!preview || !space) return snapshot
  return {
    ...snapshot,
    state: { ...snapshot.state, spaces: snapshot.state.spaces.map((candidate) => (candidate === space ? { ...candidate, theme: preview.theme } : candidate)) },
    themePreview: { spaceId: space.id, saved: space.theme }
  }
}
