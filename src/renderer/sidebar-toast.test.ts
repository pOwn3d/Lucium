// The notice of the window is not drawn at the foot of the sidebar any more (§ 4.9, SPEC § 19.5 and § 19.11): it is the view of the messages, laid over the page at
// its bottom left (renderer/messages.tsx, shell/browser-layout.ts). What the notice does (its words, its buttons, the pause under the pointer, the cross that is
// the second action) is tested where it is drawn (ui/messages.test.ts); this file keeps the sidebar from drawing a second one.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { toastMessage } from '@shared/message-queue'
import { Messages } from './ui/Messages'

const read = (name: string): string => readFileSync(join(__dirname, name), 'utf8')

describe('the notice of the window', () => {
  it('is not drawn by the sidebar: no region, no component, no style at its foot', () => {
    const sidebar = read('Sidebar.tsx')
    expect(sidebar).not.toContain('toast-region')
    expect(sidebar).not.toContain('SidebarToast')
    expect(read('sidebar.css')).not.toMatch(/\.sidebar \.toast\b/)
  })

  it('breaks onto lines when it must be read whole: the name of an extension that gave the proxy back', () => {
    const name = 'S'.repeat(60)
    const message = toastMessage({ id: 1, message: `${name} a rendu le proxy`, durationMs: 1000, whole: true })
    const markup = renderToStaticMarkup(createElement(Messages, { messages: [message], closeLabel: 'x', onDismiss: () => undefined, onAction: () => undefined }))
    expect(markup).toContain('lu-message whole')
    expect(markup).toContain(name)
    expect(read('ui/ui.css')).toContain('width: 420px; height: auto;')
    const rule = read('ui/ui.css').split('\n').find((line) => line.startsWith('.lu-message.whole .lu-message-text {')) ?? ''
    expect(rule).toContain('white-space: normal')
    expect(rule).toContain('overflow-wrap: anywhere')
    expect(rule).not.toContain('ellipsis')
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
