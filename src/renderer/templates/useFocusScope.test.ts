// @vitest-environment happy-dom
// The ring of the focus a panel opens with (useFocusScope.ts, `quietFocus`): hidden until the keyboard is used, never on a field.

import { afterEach, describe, expect, it } from 'vitest'
import css from '../ui/ui.css?raw'
import { quietFocus } from './useFocusScope'

afterEach(() => document.body.replaceChildren())

function panel(html: string): HTMLElement {
  document.body.innerHTML = `<div class="lu">${html}</div>`
  return document.body.firstElementChild as HTMLElement
}
const quiet = (root: HTMLElement): boolean => root.hasAttribute('data-quiet-focus')

describe('the ring of the focus a panel places itself', () => {
  it('waits for the first key, whichever it is', () => {
    const root = panel('<button>Un</button><button>Deux</button>')
    root.querySelector('button')!.focus()
    quietFocus(root)
    expect(quiet(root)).toBe(true)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }))
    expect(quiet(root)).toBe(false)
  })

  it('comes back when the focus moves', () => {
    const root = panel('<button>Un</button><button>Deux</button>')
    const [first, second] = [...root.querySelectorAll('button')]
    first!.focus()
    quietFocus(root)
    second!.focus()
    expect(quiet(root)).toBe(false)
  })

  it('is never hidden on a field, nor for a focus outside the panel', () => {
    const root = panel('<input type="text"><button>Un</button>')
    root.querySelector('input')!.focus()
    quietFocus(root)
    expect(quiet(root)).toBe(false)
    root.querySelector('input')!.blur()
    quietFocus(root)
    expect(quiet(root)).toBe(false)
  })

  it('is hidden by its colour, and by no `outline: none`: forced colours still draw it', () => {
    expect(/\.lu\[data-quiet-focus\] :focus-visible \{([^}]*)\}/.exec(css)![1]!.trim()).toBe('outline-color: transparent;')
  })
})
