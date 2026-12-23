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
const run = (elsewhere = false) => saveResourceSnapshot({ win: {} as never, toast, processes: [{ pid: 1, type: 'Browser', cpu: 1, memoryKb: 100 }], tabs: { open: 2, awake: 1 }, totalMemoryMb: 8192, memoryPressure: false, addresses: ['https://a.example.org/x?q=1'] }, elsewhere)

beforeEach(() => {
  setLanguage('fr')
  vi.clearAllMocks()
  h.answer = { canceled: false, filePath: '/chosen/state.json' }
})

describe('saving the state of the resources', () => {
  it('writes in Downloads at once, with no dialog, the domains only', async () => {
    const path = await run()
    expect(h.dialog).not.toHaveBeenCalled()
    expect(h.write).toHaveBeenCalledTimes(1)
    expect(posix(h.write.mock.calls[0]![0] as string)).toMatch(/^\/downloads\/lucium-releve-.*\.json$/)
    expect(path).toBe(h.write.mock.calls[0]![0])
    expect(JSON.parse(h.write.mock.calls[0]![1] as string)).toMatchObject({ lucium: '1.1.26', tabs: { open: 2, awake: 1 }, domains: ['example.org'] })
    expect(h.noted).toHaveBeenCalledWith(path)
    expect(toast).not.toHaveBeenCalled()
  })

  it('never takes the place of a file already in Downloads: the next one is numbered', async () => {
    h.write.mockRejectedValueOnce(Object.assign(new Error('there'), { code: 'EEXIST' }))
    const path = await run()
    expect(path).toMatch(/lucium-releve-\d{4}-\d\d-\d\d-\d{4}-2\.json$/)
    expect(h.write.mock.calls.map((call) => call[2])).toEqual([{ encoding: 'utf8', flag: 'wx' }, { encoding: 'utf8', flag: 'wx' }])
    expect(h.noted).toHaveBeenCalledWith(path)
  })

  it('answers null and logs when Downloads cannot be written', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    h.write.mockRejectedValueOnce(Object.assign(new Error('denied'), { code: 'EACCES' }))
    expect(await run()).toBe(false)
    expect(error).toHaveBeenCalledTimes(1)
    expect(h.noted).not.toHaveBeenCalled()
  })

  it('asks where when the person chooses another folder, and says where it went', async () => {
    expect(await run(true)).toBe('/chosen/state.json')
    expect(posix((h.dialog.mock.calls[0]![1] as { defaultPath: string }).defaultPath)).toMatch(/lucium-releve-.*\.json$/)
    expect(h.write.mock.calls[0]![0]).toBe('/chosen/state.json')
    expect(toast).toHaveBeenCalledWith(expect.stringContaining('/chosen/state.json'))
  })

  it('writes and says nothing when the person gives up', async () => {
    h.answer = { canceled: true }
    expect(await run(true)).toBeNull()
    expect(h.write).not.toHaveBeenCalled()
    expect(toast).not.toHaveBeenCalled()
  })

  it('says a write that fails in the chosen folder', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    h.write.mockRejectedValueOnce(Object.assign(new Error('full'), { code: 'ENOSPC' }))
    expect(await run(true)).toBe(false)
    expect(toast).toHaveBeenCalledWith(expect.stringContaining('state.json'))
    expect(h.noted).not.toHaveBeenCalled()
  })
})
