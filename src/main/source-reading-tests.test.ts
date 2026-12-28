// A test can have the text of the product from a support (`mainSource()`: index.ts and what it wires, `browserSource()`: the layers of the shell,
// `engineSource()`: the engine) or read a source file itself. A test that matches this text proves that a line is written, not that it runs: it passes on a line
// in a dead branch, and fails on a renaming that changes nothing. It is the last resort for a line of wiring nothing can run without Electron.
// The tests that use them are listed here. A new one fails this test: exercise the method on a stand-in (stand-in.test-support.ts) or in an
// engine suite instead. One that no longer reads the source fails it too until its line is removed, so the list only gets shorter.

import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const ROOT = fileURLToPath(new URL('../..', import.meta.url))

/**
 * The tests that read the sources, frozen on 24 December 2026: through one of the supports above, or by reading a `.ts`/`.tsx` file themselves
 * (`readFileSync`, `?raw`) and matching its text. Some are tests of structure by design (that something is absent cannot be shown by a run); the
 * others are to be turned into tests of behaviour, and leave the list as they are.
 */
const KNOWN: readonly string[] = [
  'src/main/demo-wiring.test.ts',
  'src/main/engine/download-paths.test.ts',
  'src/main/engine/file-offer-wiring.test.ts',
  'src/main/engine/notification-click-wiring.test.ts',
  'src/main/engine/open-questions.test.ts',
  'src/main/engine/passkey-wiring.test.ts',
  // Added after the freeze: the two calls of index.ts that no test can run without Electron (software drawing, card 2212).
  'src/main/engine/protected-videos.test.ts',
  'src/main/engine/software-drawing-wiring.test.ts',
  'src/main/engine/web-store-transport.test.ts',
  'src/main/ipc-lock-coverage.test.ts',
  'src/main/launch-wiring.test.ts',
  'src/main/little-name-source.test.ts',
  'src/main/make-dmg.test.ts',
  'src/main/panel-scaling-wiring.test.ts',
  'src/main/persistence-notices.test.ts',
  'src/main/platform/build-files.test.ts',
  'src/main/platform/platform.test.ts',
  'src/main/runtime.test.ts',
  'src/main/shell/a11y-source.test.ts',
  'src/main/shell/always-on-top.test.ts',
  'src/main/shell/appearance.test.ts',
  'src/main/shell/auto-update.test.ts',
  'src/main/shell/blocked-hosts.test.ts',
  'src/main/shell/command-bar-page-centre.test.ts',
  'src/main/shell/context-menu-parts.test.ts',
  'src/main/shell/discover-return-wiring.test.ts',
  'src/main/shell/file-offer-window.test.ts',
  'src/main/shell/front-window.test.ts',
  'src/main/shell/keep-windows-once.test.ts',
  'src/main/shell/keyboard-layout-ipc.test.ts',
  'src/main/shell/open-extensions-tab.test.ts',
  'src/main/shell/problem-report-wiring.test.ts',
  'src/main/shell/publish-queue.test.ts',
  'src/main/shell/restore-wiring.test.ts',
  'src/main/shell/secondary-windows-wiring.test.ts',
  'src/main/shell/sheets-page-centre.test.ts',
  'src/main/shell/size-suggestion.test.ts',
  'src/main/shell/software-notice-muted.test.ts',
  'src/main/shell/store-updates.test.ts',
  'src/main/shell/title-bar-windows.test.ts',
  'src/main/shell/unused-permissions-wiring.test.ts',
  'src/main/shell/video-space-pages.test.ts',
  'src/main/shortcut-recording-wiring.test.ts',
  'src/main/smoke-engine-facts-kit.test.ts',
  'src/main/smoke-hot-edge.test.ts',
  'src/main/smoke-kit-select.test.ts',
  'src/main/smoke-kit.test.ts',
  'src/main/smoke-suites.test.ts',
  'src/main/smoke-tz-locale-kit.test.ts',
  'src/main/state-version-change.test.ts',
  'src/main/sync/field-classes.test.ts',
  'src/main/sync/mac-folder.test.ts',
  'src/main/sync/sync-main-wiring.test.ts',
  'src/main/tab-drag-wiring.test.ts',
  'src/main/tidy-wiring.test.ts',
  'src/main/unpacked-integrity.test.ts',
  'src/main/windows-update-wiring.test.ts',
  'src/main/workflow-hygiene.test.ts',
  'src/main/zero-cost-inventory.test.ts',
  'src/preload/preload-standalone.test.ts',
  'src/renderer/address-place.test.ts',
  'src/renderer/anchored-panels.test.ts',
  'src/renderer/annotated-share-sheet.test.ts',
  'src/renderer/auto-veil-panel.test.ts',
  'src/renderer/card-scheme.test.ts',
  'src/renderer/command-bar-new-tab.test.ts',
  'src/renderer/confirm-boxes.test.ts',
  'src/renderer/extensions-page.test.ts',
  'src/renderer/first-known.test.ts',
  'src/renderer/fluid-panel.test.ts',
  'src/renderer/forced-colors.test.ts',
  'src/renderer/graphiste-1217-readability.test.ts',
  'src/renderer/internal-address.test.ts',
  'src/renderer/json-panel.test.ts',
  'src/renderer/live-rows.test.ts',
  'src/renderer/manage-panels-history.test.ts',
  'src/renderer/one-off-screens.test.ts',
  'src/renderer/page-annotate-command.test.ts',
  'src/renderer/panel-frames.test.ts',
  'src/renderer/platform-labels.test.ts',
  'src/renderer/reload-space.test.ts',
  'src/renderer/resource-panel.test.ts',
  'src/renderer/roles.test.ts',
  'src/renderer/root-boundary.test.ts',
  'src/renderer/row-icon-decorative.test.ts',
  'src/renderer/seen-surfaces-contrast.test.ts',
  'src/renderer/settings-structure.test.ts',
  'src/renderer/share-picker.test.ts',
  'src/renderer/shortcut-in-texts.test.ts',
  'src/renderer/shortcut-sheet.test.ts',
  'src/renderer/sidebar-bare-background.test.ts',
  'src/renderer/sidebar-toast.test.ts',
  'src/renderer/sidebar-video-veil.test.ts',
  'src/renderer/sleep-contrast.test.ts',
  'src/renderer/space-background-load.test.ts',
  'src/renderer/spec-19-20-panels.test.ts',
  'src/renderer/split-view-style.test.ts',
  'src/renderer/surfaces.test.ts',
  'src/renderer/taskmanager-percent.test.ts',
  'src/renderer/theme-editor-keys.test.ts',
  'src/renderer/toolbar-keeps-theme-color.test.ts',
  'src/renderer/toolbar-shortcuts.test.ts',
  'src/renderer/ui/accessibility.test.ts',
  'src/renderer/window-controls.test.ts',
  'src/renderer/window-menu-bar.test.ts',
  'src/renderer/window-scheme.test.ts',
  'src/renderer/window-share-command.test.ts',
  'src/shared/accessibility.test.ts',
  'src/shared/builtin-contrast.test.ts',
  'src/shared/command-bar-shortcuts.test.ts',
  'src/shared/command-bar-surface.test.ts',
  'src/shared/fake-fill.test.ts',
  'src/shared/ios-sync-contract.test.ts',
  'src/shared/ios-sync-today-contract.test.ts',
  'src/shared/ipc-policy.test.ts',
  'src/shared/new-folder.test.ts',
  'src/shared/pairing-code-format.test.ts',
  'src/shared/surface-guard.test.ts'
]

const READS_THROUGH_SUPPORT = /\b(?:mainSource|browserSource|engineSource)\(/
// A file of the product named to a reader, or imported as text.
const READS_A_SOURCE_FILE = /\b(?:readFileSync|read\w*|src|source|code|text)\(\s*(?:join\([^\n)]*?|new URL\()?\s*['"`][^'"`\n]*\.tsx?['"`]|from\s+'[^'\n]+\.tsx?\?raw'/
const MATCHES_TEXT = /\.to(?:Contain|Match)\b/

/** Whether a test matches the text of the product instead of running it. */
export const readsSource = (test: string): boolean => READS_THROUGH_SUPPORT.test(test) || (READS_A_SOURCE_FILE.test(test) && MATCHES_TEXT.test(test))

describe('the tests that read the text of the product instead of running it', () => {
  // The guard is tried on what it must see: a direct read, an import as text, and not on a test that reads a sheet or runs a method.
  it('are recognized however they read it', () => {
    // Written in pieces, so that this file does not count itself.
    const call = (reader: string, file: string) => `expect(${reader}('${file}')).${'toContain'}('x')`
    expect(readsSource(call('readFileSync', 'browser.ts'))).toBe(true)
    expect(readsSource(call('read', '../shell/browser.ts'))).toBe(true)
    expect(readsSource(`import text from './x.tsx${'?raw'}'\nexpect(text).${'toMatch'}(/a/)`)).toBe(true)
    expect(readsSource(call('readFileSync', 'tokens.css'))).toBe(false)
    expect(readsSource("expect(run()).toContain('a')")).toBe(false)
  })

  it('are the known ones: none is added, and one that stopped is taken off the list', () => {
    const found = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', 'src'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
      .split('\0')
      .filter((path) => /\.test\.tsx?$/.test(path) && path !== 'src/main/source-reading-tests.test.ts' && existsSync(join(ROOT, path)) && readsSource(readFileSync(join(ROOT, path), 'utf8')))
      .sort()
    expect(found).toEqual([...KNOWN].sort())
  })
})
