// What the window itself does for the offer of recent files: it notes a finished download, gives the sheet up with its panel and follows its tabs.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const source = (name: string): string => readFileSync(join(__dirname, name), 'utf8')

describe('the window and the offer', () => {
  it('notes a download that changed, with its private mark', () => {
    expect(source('browser.ts')).toMatch(/const row = \{ \.\.\.download, .*\.\.\.\(this\.isPrivate\(\) \? \{ private: true \} : \{\}\) \}\n.*\n\s*rememberDownload\(row\)/)
  })

  it('gives the sheet up when its panel closes or is replaced', () => {
    const overlay = source('browser-overlay.ts')
    expect(overlay).toContain("if (closing.panel === 'fileoffer') this.dismissFileOffer()")
    expect(overlay).toContain("if (this.overlayRequest?.panel === 'fileoffer' && request.panel !== 'fileoffer') this.dismissFileOffer()")
  })

  it('follows its tabs at every change of the state', () => {
    expect(source('browser-layout.ts')).toMatch(/protected sync\(\): void \{[\s\S]{0,200}this\.followFileOffer\(\)/)
  })
})
