import { describe, expect, it, vi } from 'vitest'
import { planExtensionOpen } from './extension-window-open'

const ID = 'abcdefghijklmnopabcdefghijklmnop'
const OTHER = 'ponmlkjihgfedcbaponmlkjihgfedcba'
const clicked = (): boolean => true
const OWN = `chrome-extension://${ID}`
const plan = (url: unknown, disposition: unknown = 'foreground-tab', gesture: () => boolean = clicked, origins: string[] = [OWN]) => planExtensionOpen({ url, disposition, extensionId: ID, origins: () => origins }, gesture)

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

  it.each(['file:', 'ftp:', 'crx:', 'lucium:'])('takes no %s address for a page of the extension, whatever its host', (scheme) => {
    expect(plan(`${scheme}//${ID}/x`)).toEqual({ kind: 'deny', why: `a window.open to ${scheme}` })
  })

  it.each([
    ['a web page shown in the window', ['https://evil.example']],
    ['a web frame in a page of the extension', [OWN, 'https://evil.example']],
    ['a sandboxed frame', [OWN, 'null']],
    ['another extension framed', [OWN, `chrome-extension://${OTHER}`]],
    ['frames that cannot be read', []]
  ])('refuses a page of the extension asked with %s, without using the click up', (_case, origins) => {
    const gesture = vi.fn(clicked)
    expect(plan(`${OWN}/options.html?x=1`, 'foreground-tab', gesture, origins)).toEqual({ kind: 'deny', why: 'a window.open to a page of the extension while another origin is in the window' })
    expect(gesture).not.toHaveBeenCalled()
  })

  it('still opens a web link from a web page shown in the window', () => {
    expect(plan('https://example.com/', 'foreground-tab', clicked, ['https://evil.example']).kind).toBe('tab')
  })

  it('takes no page for its own when the extension is not known', () => {
    expect(planExtensionOpen({ url: 'chrome-extension:///popup.html', extensionId: '', origins: () => ['chrome-extension://'] }, clicked).kind).toBe('deny')
  })

  it.each(['', 'not an address', 'https://', undefined, 42, { toString: () => 'https://example.com/' }])('refuse une adresse invalide : %s', (url) => {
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
