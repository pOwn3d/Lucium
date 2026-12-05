import { describe, expect, it, vi } from 'vitest'
import { planExtensionOpen } from './extension-window-open'

const ID = 'abcdefghijklmnopabcdefghijklmnop'
const OTHER = 'ponmlkjihgfedcbaponmlkjihgfedcba'
const clicked = (): boolean => true
const plan = (url: unknown, disposition: unknown = 'foreground-tab', gesture: () => boolean = clicked) => planExtensionOpen({ url, disposition, extensionId: ID }, gesture)

describe('window.open from a window of an extension', () => {
  it('ouvre un onglet pour un lien web', () => {
    expect(plan('https://accounts.example.com/oauth?client_id=1')).toEqual({ kind: 'tab', url: 'https://accounts.example.com/oauth?client_id=1', active: true })
    expect(plan('http://example.com/', 'new-window')).toEqual({ kind: 'tab', url: 'http://example.com/', active: true })
  })

  it('keeps a Cmd+click in the background', () => {
    expect(plan('https://example.com/', 'background-tab')).toEqual({ kind: 'tab', url: 'https://example.com/', active: false })
  })

  it('opens a page of the same extension in a tab', () => {
    expect(plan(`chrome-extension://${ID}/options.html#account`)).toEqual({ kind: 'tab', url: `chrome-extension://${ID}/options.html#account`, active: true })
  })

  it.each([
    ['file:///etc/passwd', 'file:'],
    ['chrome://settings', 'chrome:'],
    ['data:text/html,<p>x', 'data:'],
    ['javascript:alert(1)', 'javascript:'],
    ['devtools://devtools/bundled/inspector.html', 'devtools:'],
    ['blob:https://example.com/123', 'blob:'],
    ['mailto:someone@example.com', 'mailto:'],
    ['about:blank', 'about:'],
    ['lucium://settings', 'lucium:'],
    [`chrome-extension://${OTHER}/popup.html`, 'chrome-extension:']
  ])('refuse un schéma non web : %s', (url, scheme) => {
    expect(plan(url)).toEqual({ kind: 'deny', why: `a window.open to ${scheme}` })
  })

  it('takes no page for its own when the extension is not known', () => {
    expect(planExtensionOpen({ url: 'chrome-extension:///popup.html', extensionId: '' }, clicked).kind).toBe('deny')
  })

  it.each(['', 'not an address', 'https://', undefined, 42])('refuse une adresse invalide : %s', (url) => {
    expect(plan(url)).toEqual({ kind: 'deny', why: 'a window.open to no valid address' })
  })

  it('refuse sans geste', () => {
    expect(plan('https://example.com/', 'foreground-tab', () => false)).toEqual({ kind: 'deny', why: 'a window.open that no click explains' })
  })

  it('does not use the click up for what it refuses anyway', () => {
    const gesture = vi.fn(clicked)
    plan('file:///etc/passwd', 'foreground-tab', gesture)
    expect(gesture).not.toHaveBeenCalled()
  })
})
