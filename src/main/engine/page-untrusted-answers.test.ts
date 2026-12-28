// What a page says about itself, or answers from its own world, is not believed beyond what the main process knows.

import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', async () => (await import('./electron-page.test-support')).electronStub({ app: { getPath: (name: string) => `/tmp/lucium-test-${name}`, isPackaged: false }, session: { defaultSession: {} } }))

const { ElectronPageMedia } = await import('./electron-page-media')
const methods = ElectronPageMedia.prototype as unknown as Record<string, (this: unknown, ...args: unknown[]) => unknown>

describe('a page that says it is in a call', () => {
  const report = (capturing: boolean): unknown => {
    const update = vi.fn()
    methods['reportTrackActions']!.call({ capturing, events: { update }, id: 'p' }, ['live'])
    return update.mock.calls[0]![0].callSession
  }

  it('is believed only when it was given the camera, the microphone or a screen', () => {
    expect(report(false)).toBeNull()
    expect(report(true)).toEqual({ commands: [] })
  })
})

describe('the text read from a page', () => {
  it('is cut by the main process, whatever the page answers', async () => {
    const page = { gone: false, webContents: { executeJavaScript: async () => 'x'.repeat(100) } }
    expect(await methods['readText']!.call(page, 10)).toBe('x'.repeat(10))
  })
})
