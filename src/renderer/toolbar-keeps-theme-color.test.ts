import { describe, expect, it } from 'vitest'
import layoutSource from '../main/shell/browser-layout.ts?raw'
import toolbarSource from './Toolbar.tsx?raw'

// The chief's complaint (card 1754): the address bar went white or black from one page to the next, following the page's `theme-color`.
// The bar keeps the colour of the Lucium theme; the colour a page declares still tints the panels over it, never the bar.
describe('the toolbar keeps the colour of its theme', () => {
  it('the toolbar component sets no inline colour from the page of the tab', () => {
    expect(toolbarSource).not.toMatch(/toolbarTint/)
    expect(toolbarSource).not.toMatch(/tabInfo\?\.color/)
    expect(toolbarSource).not.toMatch(/--toolbar-bg/)
  })

  it('the window places the page and the system buttons without the colour of the page', () => {
    expect(layoutSource).not.toMatch(/pageColor/)
    expect(layoutSource).not.toMatch(/toolbarIsLight\([^)]*\.color/)
  })
})
