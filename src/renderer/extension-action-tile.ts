// The tile of an extension that has no icon, in the toolbar (design handoff § 14): 22 px, --accent-doux, the first letter of its name. The library's
// <browser-action-list> draws that letter in its shadow root on a grey of its own (`.action.no-icon::after`), which no rule of the page can reach (a
// part takes no class after it): one more style is put in that shadow root, after the library's, with the tokens only. The custom properties cross the
// shadow boundary, so the tile follows the theme and the scheme.

/** Marks the style once it is in a shadow root: the list is made again for another profile, and its root keeps what it was given. */
export const ACTION_TILE_MARK = 'lucium-action-tile'

export const ACTION_TILE_CSS = `
.action.no-icon::after {
  width: 22px;
  height: 22px;
  border-radius: 6px;
  background-color: var(--accent-doux);
  color: var(--accent);
  font-size: 11px;
  font-weight: 600;
}`

/** Puts the tile's style in the shadow root of a <browser-action-list>, once; nothing when the list has no root (a private window defines no such element). */
export function dressActionTiles(shadow: ShadowRoot | null | undefined): void {
  if (!shadow || shadow.querySelector(`style[data-${ACTION_TILE_MARK}]`)) return
  const style = shadow.ownerDocument.createElement('style')
  style.setAttribute(`data-${ACTION_TILE_MARK}`, '')
  style.textContent = ACTION_TILE_CSS
  shadow.appendChild(style)
}
