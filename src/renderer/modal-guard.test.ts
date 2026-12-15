// A modal is drawn by the shared components of ./ui/surfaces.tsx (Sheet, Dialog, Popover): same opaque ground, layer, buttons, focus and Escape (carte 1746).
// This guard stops the list of modals that bring their own markup from growing. A file that migrates leaves LEGACY (the test says so); a new modal uses the components.

import { describe, expect, it } from 'vitest'

const sources = import.meta.glob(['./**/*.tsx', '!./**/*.test.tsx'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>

/** Files that still write `role="dialog"` or `role="alertdialog"` themselves. They are to move onto Sheet or Dialog, never to be joined by another. */
const LEGACY = [
  'AnnotateSheet.tsx',
  'BoostEditor.tsx',
  'CommandBar.tsx',
  'CookieManager.tsx',
  'Discover.tsx',
  'ImportSheet.tsx',
  'LeaveSheet.tsx',
  'LiveFolderSheet.tsx',
  'NoticesPanel.tsx',
  'Panels.tsx',
  'PasswordsPanel.tsx',
  'ResourcePanel.tsx',
  'SharePicker.tsx',
  'ShortcutSheet.tsx',
  'SiteData.tsx',
  'SitePanel.tsx',
  'SyncSettings.tsx',
  'TabGrid.tsx',
  'TabSearch.tsx',
  'ThemeEditor.tsx',
  'TranslatePopover.tsx',
  'TranslateSelection.tsx',
  'littlearc.tsx',
  'settings-parts.tsx',
  'templates/Invite.tsx',
  'templates/ListPanel.tsx',
  'templates/Sheet.tsx'
]

/** The files outside the shared components that mark a dialog of their own. */
const handDrawn = (): string[] =>
  Object.entries(sources)
    .filter(([path, source]) => !path.startsWith('./ui/') && /role=["'](?:alert)?dialog["']/.test(source))
    .map(([path]) => path.slice(2))
    .sort()

describe('the modals of the interface', () => {
  it('are drawn by Sheet, Dialog or Popover: no new file writes a dialog of its own', () => {
    expect(handDrawn().filter((file) => !LEGACY.includes(file))).toEqual([])
  })

  it('leave the list of the legacy ones when they move onto the shared components', () => {
    expect(LEGACY.filter((file) => !handDrawn().includes(file))).toEqual([])
  })

  it('keep the confirmation of the settings on the shared Dialog (ArcDialog is a thin name for it)', () => {
    const source = sources['./ArcDialog.tsx']!
    expect(source).toContain("from './ui/surfaces'")
    expect(source).toMatch(/<Dialog\b/)
  })
})
