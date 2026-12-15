// The notice of the window is not drawn at the foot of the sidebar any more (§ 4.9, SPEC § 19.5 and § 19.11): it is the view of the messages, laid over the page at
// its bottom left (renderer/messages.tsx, shell/browser-layout.ts). What the notice does (its words, its buttons, the pause under the pointer, the cross that is
// the second action) is tested where it is drawn (ui/messages.test.ts); this file keeps the sidebar from drawing a second one.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (name: string): string => readFileSync(join(__dirname, name), 'utf8')

describe('the notice of the window', () => {
  it('is not drawn by the sidebar: no region, no component, no style at its foot', () => {
    const sidebar = read('Sidebar.tsx')
    expect(sidebar).not.toContain('toast-region')
    expect(sidebar).not.toContain('SidebarToast')
    expect(read('sidebar.css')).not.toMatch(/\.sidebar \.toast\b/)
  })

  it('is drawn by the view of the messages, which answers through the channels of the notice and keeps no clock of its own', () => {
    const view = read('messages.tsx')
    expect(view).toContain('<Messages')
    expect(view).toContain('toastMessage(toast)')
    expect(view).toContain('act.toastHold(id, held)')
    expect(view).toContain('act.toastDismiss(id)')
    expect(view).toContain('act.toastAction(id, second)')
  })
})
