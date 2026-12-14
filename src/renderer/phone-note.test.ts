// @vitest-environment happy-dom
// The note beside the phone of « Aperçu mobile »: it must leave the page's native view its whole width, whatever the zooms, or its words and
// its button end up under the page. The layout itself cannot be measured here: what is checked is the width handed to the stylesheet, and the
// rules that use it.

import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { t } from '@shared/i18n'
import { PhoneNote } from './PhoneNote'
import styles from './styles.css?raw'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const roots: Array<() => void> = []
function render(zoom: number, uiScale: number, onLeave: () => void = () => undefined): HTMLElement {
  const host = document.body.appendChild(document.createElement('div'))
  const root = createRoot(host)
  act(() => root.render(createElement(PhoneNote, { zoom, uiScale, onLeave })))
  roots.push(() => act(() => root.unmount()))
  return host.querySelector<HTMLElement>('.phone-note')!
}
afterEach(() => {
  for (const unmount of roots.splice(0)) unmount()
})

describe('the note of the mobile preview', () => {
  it.each([
    [1, 100, '390px'],
    [1.5, 100, '585px'],
    [2, 100, '780px'],
    [1, 200, '195px']
  ])('page at %s and interface at %s %: leaves %s to the phone', (zoom, uiScale, width) => {
    expect(render(zoom, uiScale).style.getPropertyValue('--phone-width')).toBe(width)
  })

  it('leaves the preview with its button', () => {
    const onLeave = vi.fn()
    const button = render(1, 100, onLeave).querySelector('button')!
    expect(button.textContent).toBe(t('app.quitter-l-apercu-mobile'))
    act(() => button.click())
    expect(onLeave).toHaveBeenCalledOnce()
  })

  it('takes its width from that room, wraps its button and says nothing where the words do not fit', () => {
    expect(styles).toContain('.phone-note { width: max(0px, calc((100% - var(--phone-width, 390px)) / 2)); container-type: inline-size;')
    expect(styles).toMatch(/\.phone-note button \{[^}]*max-width: 100%;[^}]*overflow-wrap: anywhere;/)
    expect(styles).toContain('@container (width < 72px) { .phone-note button { padding-inline: 0; } }')
    expect(styles).toContain('@container (width < 48px) { .phone-note > * { display: none; } }')
  })
})
