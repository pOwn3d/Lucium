// @vitest-environment happy-dom
// The accessibility checklist of the design handoff (docs/refonte/SPEC.md § 16), the parts that a test can hold: the name of an icon button and its tooltip,
// Escape and the focus that goes back, a gravity that is never told by its colour alone, an action that is never shown by the pointer alone, a focus ring that
// nothing removes, and a layout that wraps instead of cutting at a large size. What needs a screen or VoiceOver is not here (docs/accessibilite.md).

import { act, createElement, useState, type ReactElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Button, IconButton } from './controls'
import { Menu } from './Menu'
import { Banner, Dialog, Sheet, type Gravity } from './surfaces'
import uiSheet from './ui.css?raw'
import toolbarSource from '../Toolbar.tsx?raw'
import sidebarRowsSource from '../SidebarRows.tsx?raw'

vi.mock('../api', () => ({ api: () => ({ tooltip: () => undefined }) }))
// The tooltip is the application's (tooltip.ts); what it is handed as its text is what counts here.
vi.mock('../tooltip', () => ({ tipProps: (text: string) => ({ 'data-tip': text }) }))

const stylesheets = import.meta.glob('../**/*.css', { query: '?raw', import: 'default', eager: true }) as Record<string, string>

let host: HTMLElement
let root: Root

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

const mount = (element: ReactElement): void => act(() => root.render(element))
const one = (selector: string): HTMLElement => host.querySelector<HTMLElement>(selector)!
const press = (key: string): void => act(() => void document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })))
const click = (element: HTMLElement): void => act(() => element.click())

const code = (sheet: string): string => sheet.replace(/\/\*[\s\S]*?\*\//g, '')
const rulesOf = (sheet: string): Array<{ selectors: string[]; body: string }> =>
  [...code(sheet).matchAll(/([^{}@]+)\{([^{}]*)\}/g)].map((rule) => ({ selectors: rule[1]!.split(',').map((selector) => selector.trim().replace(/\s+/g, ' ')), body: rule[2]!.trim() }))

describe('an icon button', () => {
  it.each(['Close', 'Mute the tab', 'Stop Sample from capturing the sound'])('has the same text for the screen reader and for the tooltip: %s', (label) => {
    mount(createElement(IconButton, { icon: 'close', label }))
    expect(one('button').getAttribute('aria-label')).toBe(label)
    expect(one('button').getAttribute('data-tip')).toBe(label)
  })

  it('that stops the capture of the sound by an extension says the action in both, and keeps who is capturing as its description', () => {
    // Both buttons (the toolbar and the row of a tab) carry the action as their name and as their tooltip; who is capturing is the description.
    for (const source of [toolbarSource, sidebarRowsSource]) {
      const name = [...source.matchAll(/aria-label=\{t\('(tab-capture\.[^']+)'/g)].map((found) => found[1]!)
      expect(name, 'the name of the capture button').toEqual(['tab-capture.arreter-la-capture-du-son-par-name'])
      expect(source).toMatch(/(?:title=\{|tipProps\()t\('tab-capture\.arreter-la-capture-du-son-par-name'/)
      expect(source).toMatch(/aria-description=\{t\('tab-capture\.name-capte-le-son-de-cet-onglet'/)
    }
  })
})

describe('Escape', () => {
  /** A button that opens `surface`, which the surface closes by its own request: the host drops it, as a screen does. */
  const opener = (surface: (close: () => void) => ReactElement): ReactElement => {
    const Host = () => {
      const [open, setOpen] = useState(false)
      return createElement('div', null, createElement('button', { id: 'trigger', type: 'button', onClick: () => setOpen(true) }, 'Open'), open ? surface(() => setOpen(false)) : null)
    }
    return createElement(Host)
  }
  const openFrom = (surface: (close: () => void) => ReactElement, selector: string): HTMLElement => {
    mount(opener(surface))
    const trigger = one('#trigger')
    trigger.focus()
    click(trigger)
    expect(host.querySelector(selector), 'the surface is open').not.toBeNull()
    expect(document.activeElement, 'the focus moved into the surface').not.toBe(trigger)
    return trigger
  }

  it('closes a sheet and gives the focus back to what opened it', () => {
    const trigger = openFrom((close) => createElement(Sheet, { icon: 'history', title: 'History', onCancel: close, actions: createElement(Button, { children: 'Close' }) }), '.lu-sheet')
    press('Escape')
    expect(host.querySelector('.lu-sheet')).toBeNull()
    expect(document.activeElement).toBe(trigger)
  })

  it('closes a dialogue and gives the focus back to what opened it', () => {
    const trigger = openFrom((close) => createElement(Dialog, { gravity: 'info', title: 'Sure?', cancelLabel: 'Cancel', confirmLabel: 'Yes', onCancel: close, onConfirm: close }), '.lu-dialog')
    press('Escape')
    expect(host.querySelector('.lu-dialog')).toBeNull()
    expect(document.activeElement).toBe(trigger)
  })

  it('closes a menu and gives the focus back to what opened it', () => {
    const trigger = openFrom((close) => createElement(Menu, { label: 'Actions', entries: [{ id: 'copy', label: 'Copy' }], onChoose: close, onClose: close }), '[role="menu"]')
    press('Escape')
    expect(host.querySelector('[role="menu"]')).toBeNull()
    expect(document.activeElement).toBe(trigger)
  })
})

describe('a gravity', () => {
  const GRAVITIES: Gravity[] = ['info', 'attention', 'danger', 'succes']

  it('is told by an icon of its own as well as by its colour, in a banner and in a dialogue', () => {
    const drawn = (make: (gravity: Gravity) => ReactElement): string[] =>
      GRAVITIES.map((gravity) => {
        mount(make(gravity))
        return one('.lu-gravity svg').innerHTML
      })
    const banner = drawn((gravity) => createElement(Banner, { gravity, children: 'Text' }))
    const dialog = drawn((gravity) => createElement(Dialog, { gravity, title: 'Title', confirmLabel: 'OK', onCancel: vi.fn(), onConfirm: vi.fn() }))
    for (const icons of [banner, dialog]) {
      expect(icons.every((icon) => icon.length > 0)).toBe(true)
      expect(new Set(icons).size, 'four gravities, four drawings').toBe(4)
    }
  })

  it('draws the banners of P10: 36 px, the radius of 8, information on the soft accent, its actions as words', () => {
    expect(uiSheet).toMatch(/\.lu-banner \{[^}]*min-height: 36px;[^}]*border-radius: var\(--r-moyen\);/)
    expect(uiSheet).toContain('.lu-banner.info { background: var(--accent-doux); }')
    expect(uiSheet).toContain('.lu-banner.info > .lu-gravity { color: var(--accent); }')
    expect(uiSheet).toContain('.lu-banner-actions button.quiet, .lu-banner.attention .lu-banner-actions button { color: var(--texte); }')
    mount(createElement(Banner, { gravity: 'attention', actions: createElement('button', { type: 'button' }, 'Corriger'), children: 'Text' }))
    expect(one('.lu-banner > .lu-banner-actions button').textContent).toBe('Corriger')
  })

  it('shows what a rule of a passphrase asks with a mark and not by a colour alone', () => {
    // The two rules of PassphraseFields change colour when met; each also gets a `check` icon (controls.tsx), which the text does not need to repeat.
    expect(uiSheet).toMatch(/\.lu-rule\.met \{ color: var\(--succes\); \}/)
    const controls = import.meta.glob('./controls.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
    expect(controls['./controls.tsx']!.match(/\{state\.(longEnough|identical) && <Icon name="check" \/>\}/g)).toHaveLength(2)
  })
})

describe('the stylesheets', () => {
  // An action that only exists under the pointer cannot be reached by the keyboard or read by a screen reader: whatever is shown on `:hover` is shown on a
  // focus as well, in the same rule.
  it('show nothing on hover alone', () => {
    // These two rise from a resting `opacity` of 0.8 and 0.7: the control is there before the pointer, and focusable.
    const rest = new Set(['auto-reload.css|.sidebar .tab:hover .auto-reload-mark', 'boosts-editor.css|.bx-site-x:hover'])
    const alone: string[] = []
    let checked = 0
    for (const [path, sheet] of Object.entries(stylesheets)) {
      for (const { selectors, body } of rulesOf(sheet)) {
        const reveals = /(^|[;\s])(opacity:\s*1\s*($|;)|visibility:\s*visible|display:\s*(inline|flex|grid|block))/.test(body)
        const hover = selectors.filter((selector) => selector.includes(':hover'))
        if (!reveals || hover.length === 0) continue
        checked++
        if (selectors.some((selector) => /:focus(-within|-visible)?\b/.test(selector))) continue
        for (const selector of hover) if (!rest.has(`${path.split('/').pop()}|${selector}`)) alone.push(`${path}: ${selector}`)
      }
    }
    expect(checked, 'the rules that reveal on hover were found').toBeGreaterThan(10)
    expect(alone).toEqual([])
  })

  it('of the components take away no focus ring without putting another in its place', () => {
    // The chosen entry of a menu is the one with the focus, drawn by its fill, and so is the option the keys reach in the list of a drop-down (the
    // focus stays on its button, which keeps its ring); the field of a search takes the ring on its box (`:focus-within`), so its input may drop the ring
    // that `.lu :focus-visible` would draw (`.lu-search input:focus-visible`) only while that box ring exists, which the two checks below require.
    const removed = rulesOf(uiSheet).filter((rule) => /(^|[;\s])outline:\s*(0|none)\b/.test(rule.body)).flatMap((rule) => rule.selectors)
    expect(removed.sort()).toEqual(['.lu .lu-menu-row:focus', '.lu .lu-menu-row.active', '.lu-search input', '.lu-search input:focus-visible'].sort())
    expect(code(uiSheet)).toContain('.lu-search:focus-within { border-color: transparent; outline: 2px solid var(--accent)')
    // The box ring is never removed or weakened in the same sheet: no later rule may switch it off.
    expect(rulesOf(uiSheet).filter((rule) => rule.selectors.includes('.lu-search:focus-within') && /outline:\s*(0|none)\b/.test(rule.body))).toEqual([])
    expect(code(uiSheet)).toMatch(/\.lu:focus-visible, \.lu :focus-visible \{ outline: var\(--focus-largeur\) solid var\(--focus\);/)
  })

  it('of the components let the foot, the header and the popover shrink or wrap at a large size of the interface', () => {
    const body = (selector: string): string => rulesOf(uiSheet).find((rule) => rule.selectors.includes(selector))?.body ?? ''
    for (const selector of ['.lu-sheet-head', '.lu-sheet-foot', '.lu-dialog footer', '.lu-popover-foot']) expect(body(selector), selector).toContain('flex-wrap: wrap')
    expect(body('.lu-popover')).toContain('max-width: calc(100vw - var(--e-4))')
    // A height that is only a minimum lets a line of text grow with the size.
    for (const selector of ['.lu-sheet-head', '.lu-sheet-foot']) expect(body(selector), selector).toContain('min-height')
  })
})
