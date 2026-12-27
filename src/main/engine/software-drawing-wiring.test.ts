// The wiring of « Dessiner sans la carte graphique » in the main process, which no test can start without Electron: index.ts is read as text.
// What these lines call is run for real in software-drawing.test.ts and shell/software-rendering.test.ts.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

describe('the wiring of drawing without the graphics card', () => {
  it('is asked before the application is ready, follows the setting, and keeps the notice quiet', () => {
    const main = readFileSync(join(__dirname, '..', 'index.ts'), 'utf8')
    expect(main.indexOf('applySoftwareDrawing({')).toBeGreaterThan(-1)
    expect(main.indexOf('applySoftwareDrawing({')).toBeLessThan(main.indexOf('await app.whenReady()'))
    expect(main).toMatch(/followGraphicsSettings\(app\.getPath\('userData'\), sharedStore,/)
    expect(main.indexOf('applyGpuChoice({')).toBeGreaterThan(-1)
    expect(main.indexOf('applyGpuChoice({')).toBeLessThan(main.indexOf('await app.whenReady()'))
    expect(main).toMatch(/muted: \(\) => softwareDrawingChosen\(\) \|\|/)
  })

  it('tells the windows what waits for a restart and how many cards there are, and hands the Settings the restart', () => {
    const main = readFileSync(join(__dirname, '..', 'index.ts'), 'utf8')
    const browser = readFileSync(join(__dirname, '..', 'shell', 'browser.ts'), 'utf8')
    expect(browser).toContain('...graphicsRestartOfSnapshot(state.settings),')
    expect(browser).toContain('...graphicsCardsOfSnapshot(),')
    expect(main).toContain('void readGraphicsCards(app, process.platform, process.arch,')
    expect(main).toMatch(/setSettingsRestart\(\(\) => \{\s+if \(!quitRestart\.request\(\)\)/)
  })
})
