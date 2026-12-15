// The wiring of the way back after « Essayer » (discover-return.ts): the channel, the preload bridge and the interface must stay tied together, or the
// message « Revenir à la liste » disappears without any behavior test noticing. These guards read the sources; the behavior is in discover-return.test.ts.

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { DISCOVER_BACK } from '@shared/discover'

const source = (path: string) => readFileSync(fileURLToPath(new URL(`../../../${path}`, import.meta.url)), 'utf8')

describe('the channel closeOverlay of the main process', () => {
  const ipc = source('src/main/shell/ipc.ts')

  it('hands the value it receives to closeOverlayOffering, which accepts nothing but the exact value', () => {
    expect(ipc).toMatch(/import \{ closeOverlayOffering \} from '\.\/discover-return'/)
    expect(ipc).toMatch(/on<\[unknown\]>\(Channel\.closeOverlay, \(comeBack\) => closeOverlayOffering\(browser, comeBack\)\)/)
  })

  it('goes through the sender check (`on`) and not through a bare ipcMain.on', () => {
    expect(ipc).not.toMatch(/ipcMain\.on\(Channel\.closeOverlay/)
  })

  it('compares the value to the exact constant, so any other value is a simple close', () => {
    const offering = source('src/main/shell/discover-return.ts')
    expect(offering).toMatch(/comeBack !== DISCOVER_BACK/)
    expect(DISCOVER_BACK).toBe('discover')
  })
})

describe('the bridge of the preload', () => {
  const preload = source('src/preload/index.ts')
  const line = preload.split('\n').find((l) => l.includes('closeOverlay:')) ?? ''

  it('exposes closeOverlay with the one optional value, sent on the channel', () => {
    expect(line).toMatch(/closeOverlay: \(comeBack\) =>/)
    expect(line).toMatch(/ipcRenderer\.send\(Channel\.closeOverlay, comeBack\)/)
  })

  it('sends nothing more than that value (no free argument list)', () => {
    expect(line).not.toMatch(/\.\.\./)
    expect(line).not.toMatch(/\(\.\.\.args/)
  })

  it('types the argument as the one constant of the shared contract', () => {
    expect(source('src/shared/ipc-api.ts')).toMatch(/closeOverlay\(comeBack\?: typeof DISCOVER_BACK\): void/)
  })
})

describe('the Discover panel', () => {
  const discover = source('src/renderer/Discover.tsx')

  it('asks for the way back when « Essayer » runs a call', () => {
    expect(discover).toMatch(/const tryCall = [^\n]*\n\s*act\.closeOverlay\(DISCOVER_BACK\)/)
  })

  it('asks for the way back when « Essayer » opens a place, and only then', () => {
    expect(discover).toMatch(/if \(back\) act\.closeOverlay\(DISCOVER_BACK\)\s*\n\s*else act\.closeOverlay\(\)/)
    expect(discover).toMatch(/if \(entry\.try\.kind === 'open'\) go\(entry\.try\.request, true\)/)
    expect(discover).toMatch(/else go\(discoverSettingsRequest\(entry\)\)/)
  })
})
