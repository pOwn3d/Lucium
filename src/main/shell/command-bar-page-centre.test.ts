import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// The bar is drawn by the layer that covers the window; only the main process knows where the page area is, so it must hand it over when it opens the bar.
describe('command bar centring wiring', () => {
  const source = readFileSync(new URL('./browser-overlay.ts', import.meta.url), 'utf8')
  const overlay = readFileSync(new URL('../../renderer/OverlayHost.tsx', import.meta.url), 'utf8')
  it('gives the page insets to every command bar but the Mini-fenêtre one', () => {
    expect(source).toContain("request.panel === 'commandbar' && request.mode !== 'little'")
    expect(source).toContain('page: this.pageInsetsCss(request)')
    expect(readFileSync(new URL('./browser-layout.ts', import.meta.url), 'utf8')).toContain('pageInsets({ width: this.toCss(this.win.getContentBounds()).width }, this.toCss(this.stageRect()))')
  })
  it('hands them to the card', () => {
    expect(overlay).toContain('page={request.page}')
  })
})
