// Lucium said yes to the camera and macOS says no: the person is told where the refusal comes from.

import { describe, expect, it, vi } from 'vitest'

const status = vi.hoisted(() => vi.fn((_kind: string) => 'denied'))
vi.mock('electron', async () => (await import('./electron-page.test-support')).electronStub({ systemPreferences: { getMediaAccessStatus: status } }))
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))

const { ElectronEngine } = await import('./electron-engine')
const methods = ElectronEngine.prototype as unknown as Record<string, (this: unknown, ...args: unknown[]) => unknown>

function told(types: Array<'video' | 'audio'>) {
  const notice = vi.fn()
  methods['tellSystemRefusal']!.call({ pageOfContents: () => ({ screenShareBlocked: notice }) }, {}, types)
  return notice
}

describe('a camera or a microphone macOS refuses', () => {
  it('is said for each kind asked', () => {
    status.mockReturnValue('denied')
    expect(told(['video', 'audio'])).toHaveBeenCalledTimes(2)
  })

  it('is not said when macOS allows it', () => {
    status.mockReturnValue('granted')
    expect(told(['video'])).not.toHaveBeenCalled()
  })
})
