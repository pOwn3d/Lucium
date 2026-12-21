import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import { posix } from '../windows.test-support'

const h = vi.hoisted(() => ({ answer: { canceled: false, filePath: '/chosen/state.json' } as { canceled: boolean; filePath?: string }, write: vi.fn(async (..._args: unknown[]) => undefined), dialog: vi.fn(), noted: vi.fn() }))
vi.mock('electron', () => ({
  app: { getVersion: () => '1.1.26', getPath: () => '/downloads' },
  dialog: { showSaveDialog: (...args: unknown[]) => (h.dialog(...args), Promise.resolve(h.answer)) }
}))
vi.mock('node:fs/promises', () => ({ writeFile: h.write }))
vi.mock('./file-library', () => ({ noteExport: h.noted }))
const { saveResourceSnapshot } = await import('./resource-snapshot-export')

const toast = vi.fn()
const run = () => saveResourceSnapshot({ win: {} as never, toast, processes: [{ pid: 1, type: 'Browser', cpu: 1, memoryKb: 100 }], tabs: { open: 2, awake: 1 }, totalMemoryMb: 8192, memoryPressure: false })

beforeEach(() => {
  setLanguage('fr')
  vi.clearAllMocks()
  h.answer = { canceled: false, filePath: '/chosen/state.json' }
})

describe('saving the state of the resources', () => {
  it('proposes Downloads, then writes only the file the person chose and says where', async () => {
    await run()
    expect(posix((h.dialog.mock.calls[0]![1] as { defaultPath: string }).defaultPath)).toMatch(/^\/downloads\/lucium-etat-.*\.json$/)
    expect(h.write).toHaveBeenCalledTimes(1)
    expect(h.write.mock.calls[0]![0]).toBe('/chosen/state.json')
    expect(JSON.parse(h.write.mock.calls[0]![1] as string)).toMatchObject({ lucium: '1.1.26', tabs: { open: 2, awake: 1 } })
    expect(h.noted).toHaveBeenCalledWith('/chosen/state.json')
    expect(toast).toHaveBeenCalledWith(expect.stringContaining('/chosen/state.json'))
  })

  it('writes and says nothing when the person gives up', async () => {
    h.answer = { canceled: true }
    await run()
    expect(h.write).not.toHaveBeenCalled()
    expect(toast).not.toHaveBeenCalled()
  })

  it('says and logs a write that fails', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    h.write.mockRejectedValueOnce(Object.assign(new Error('full'), { code: 'ENOSPC' }))
    await run()
    expect(error).toHaveBeenCalledTimes(1)
    expect(toast).toHaveBeenCalledWith(expect.stringContaining('state.json'))
    expect(h.noted).not.toHaveBeenCalled()
  })
})
