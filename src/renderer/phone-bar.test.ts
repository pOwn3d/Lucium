import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { setLanguage } from '@shared/i18n'
import { PhoneBar } from './PhoneBar'

const noop = (): void => undefined

describe('the bar of the planche A08', () => {
  it('names the device with its size, presses the zoom in use and says what the site is told, without claiming touch', () => {
    setLanguage('fr')
    const html = renderToStaticMarkup(createElement(PhoneBar, { devices: [{ id: 'a', name: 'iPhone 15', width: 393, height: 852 }], device: 'a', zoom: 1, onDevice: noop, onRotate: noop, onZoom: noop, onLeave: noop }))
    expect(html).toContain('iPhone 15 · 393 × 852')
    expect(html).toMatch(/aria-pressed="true">100/)
    expect(html).toMatch(/un écran de 393\spx de large/)
    expect(html).toContain('le tactile')
  })
})
