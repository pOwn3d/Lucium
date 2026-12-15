// The « Translate » capture opens the sheet of TranslatePanel (panel « translate »), not the bubble of TranslatePopover: the selectors it waits for and
// crops must be ones the panel draws, or the capture would time out on the real run (which this test spares: it opens no window). The panel is read as
// source (this project of scripts has no JSX): its Sheet is named, and ui/surfaces.tsx writes that name as data-sheet.

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { FEATURE_SCENARIOS } from './features'

const source = (file: string): string => readFileSync(fileURLToPath(new URL(`../../src/renderer/${file}`, import.meta.url)), 'utf8')

describe('the « Translate » capture of the site', () => {
  it('waits for and crops selectors that the translate panel draws', () => {
    const scenario = FEATURE_SCENARIOS.find((s) => s.card === 'fn-translate-local')!
    const overlay = scenario.scene?.overlay
    expect(overlay?.request.panel).toBe('translate')
    const panel = source('TranslatePanel.tsx')
    expect(source('ui/surfaces.tsx')).toContain('data-sheet={name}')
    const selectors = [overlay!.wait, ...(scenario.crop?.selectors ?? [])]
    expect(selectors.length).toBeGreaterThan(1)
    for (const selector of selectors) {
      const named = /^\[data-sheet="([\w-]+)"\]$/.exec(selector ?? '')
      expect(named, `${selector} must be the data-sheet of the panel`).not.toBeNull()
      expect(panel, selector).toContain(`<Sheet\n      width={300}\n      name="${named![1]}"`)
    }
  })
})
