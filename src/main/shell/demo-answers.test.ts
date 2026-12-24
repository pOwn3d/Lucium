import { beforeEach, describe, expect, it, vi } from 'vitest'

const REQUEST = { source: 'chrome', categories: ['bookmarks', 'history'] }

/** The module holds the switch of the run: each test loads a copy of its own, as a launch does. */
async function fresh() {
  vi.resetModules()
  return import('./demo-answers')
}

describe('the answers of the demonstration mode', () => {
  beforeEach(() => vi.resetModules())

  it('answer nothing until a launch that passed the guards starts the demonstration: the real services run as before', async () => {
    const answers = await fresh()
    expect(answers.demoSelection()).toBeNull()
    expect(answers.demoPasswordsAnswer({ kind: 'status' })).toBeNull()
    expect(answers.demoImportSourcesAnswer()).toBeNull()
    for (const kind of ['preview', 'commit', 'undo', 'refuse'] as const) expect(answers.demoImportAnswer(kind, REQUEST)).toBeNull()
  })

  it('show the made-up vault only in the demonstration of the vault', async () => {
    const answers = await fresh()
    answers.startDemo({ zone: 'import', state: 'done' })
    expect(answers.demoPasswordsAnswer({ kind: 'status' })).toBeNull()
    const vault = await fresh()
    vault.startDemo({ zone: 'vault', state: 'unlocked' })
    expect(vault.demoPasswordsAnswer({ kind: 'status' })).toMatchObject({ ok: true, view: { vault: 'unlocked' } })
    expect(vault.demoPasswordsAnswer({ kind: 'unlock', phrase: 'anything' })).toMatchObject({ ok: false })
  })

  it('walk the import sheet from the list of browsers to the finished import, and refuse what would read the Mac, whatever the zone', async () => {
    const answers = await fresh()
    answers.startDemo({ zone: 'security', state: 'to-review' })
    expect(answers.demoImportSourcesAnswer('darwin')?.map((source) => source.id)).toEqual(['chrome', 'firefox', 'safari'])
    // Safari is a browser of macOS: neither Windows nor Linux shows it, nor the request for Full Disk Access that goes with it.
    for (const platform of ['win32', 'linux'] as const) expect(answers.demoImportSourcesAnswer(platform)?.map((source) => source.id), platform).toEqual(['chrome', 'firefox'])
    const preview = answers.demoImportAnswer('preview', REQUEST)
    expect(preview).toMatchObject({ ok: true, token: expect.any(String) })
    expect(answers.demoImportAnswer('commit', preview?.token)).toMatchObject({ ok: true, undoToken: expect.any(String) })
    expect(answers.demoImportAnswer('preview', { source: 42 })?.ok).toBe(false)
    expect(answers.demoImportAnswer('undo', 'de0de0de-0000-4000-8000-000000000002')?.ok).toBe(false)
    expect(answers.demoImportAnswer('refuse', REQUEST)?.ok).toBe(false)
  })
})
