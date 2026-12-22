// The energy state is read only when a video may give way to its picture, and each window hears of a change: lines of the shell that need a
// whole window to run, read from the source.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (file: string): string => readFileSync(join(__dirname, file), 'utf8')

describe('the energy watch in the shell', () => {
  it('is wanted on macOS with the setting on and a video behind a space, by the main window only', () => {
    expect(read('browser-layout.ts')).toContain("if (!this.isPrivate() && !this.isSecondary()) energyWatch().configure(process.platform === 'darwin' && state.settings.saverStillVideo && state.spaces.some((space) => space.background?.type === 'video'))")
  })

  it('publishes each change to every window, and lets go with it', () => {
    expect(read('browser.ts')).toContain('this.unsubscribeEnergy = energyWatch().subscribe(() => this.publish())')
    expect(read('browser.ts')).toContain('this.unsubscribeEnergy?.()')
  })
})
