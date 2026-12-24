// macOS, "Differentiate without colour": the states the interface tells apart by colour alone gain a shape, a sign or an outline. The system's answer comes with
// the snapshot (main/shell/system-differentiate.ts) as an attribute of the root; every rule that answers it is scoped under it, so nothing changes while it is off.
// The states concerned are listed in docs/fonctions.md.

import type { AttributeHost } from './accessibility'

/** The attribute of the root the stylesheets read (`:root[data-differentiate]`). */
export const DIFFERENTIATE_ATTRIBUTE = 'data-differentiate'

/** Puts the attribute on the root while the system asks to differentiate without colour, and takes it off otherwise. Idempotent: a snapshot calls it each time. */
export function applyDifferentiate(root: AttributeHost, asked: boolean): void {
  if (asked) root.setAttribute(DIFFERENTIATE_ATTRIBUTE, '')
  else root.removeAttribute(DIFFERENTIATE_ATTRIBUTE)
}
