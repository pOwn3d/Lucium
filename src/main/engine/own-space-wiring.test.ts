// The preference of a page prepared for a Space of its own is fixed when the page is made: the engine must set it from what the shell asks,
// and only then; a private window must hand the request on; a page taken over from another window was made without it.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (file: string): string => readFileSync(join(__dirname, file), 'utf8')

describe('a page made for a Space of its own', () => {
  it('gets the preference only when the shell asks for it', () => {
    expect(read('electron-engine.ts')).toContain('disableHtmlFullscreenWindowResize: opts.ownSpace === true')
    expect(read('electron-engine.ts')).toContain('page.ownSpace = !opened && opts.ownSpace === true')
  })

  it('is asked for by the pages of a private window too', () => {
    expect(read('ephemeral-scope.ts')).toContain('...(opts.ownSpace ? { ownSpace: true } : {})')
  })

  it('is asked for by the shell from the setting and the system, at each page it makes', () => {
    expect(read('../shell/browser-pages.ts')).toContain('ownSpaceWanted(this.store.get().settings.fullscreenOwnSpace, process.platform) ? { ownSpace: true } : {}')
  })
})
