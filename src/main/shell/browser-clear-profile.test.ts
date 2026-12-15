// « Effacer les données de ce profil »: the id the interface names is checked before anything is erased, and a refusal quotes a short piece of it only
// (a message of 100 Mo as an id must not become a message of 100 Mo in the answer and in the journal). The real `clearProfile` runs on a stand-in.

import { describe, expect, it, vi } from 'vitest'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))
const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

describe('Browser.clearProfile', () => {
  it('refuses an id that is no profile name, erases nothing, and quotes a short piece of it', async () => {
    const fake = fakeBrowser()
    const error = await (shell.clearProfile as (id: string) => Promise<void>).call(fake.self, `../${'x'.repeat(1_000_000)}`).then(
      () => null,
      (reason: Error) => reason
    )
    expect(error).toBeInstanceOf(Error)
    expect(error!.message.length).toBeLessThan(100)
    expect(fake.names()).toEqual([])
  })
})
