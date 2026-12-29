import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { noteStart, noteStarted, offerRecovery, STARTS_FILE, type GuardIo, type RecoveryDeps } from './startup-guard'

function disk(): GuardIo & { files: Record<string, string>; warnings: string[] } {
  const files: Record<string, string> = {}
  const warnings: string[] = []
  return { files, warnings, read: (path) => files[path] ?? null, write: (path, text) => void (files[path] = text), warn: (line) => void warnings.push(line) }
}
const file = join('/data', STARTS_FILE)

describe('the starts that never reached a window', () => {
  it('are counted while each run ends abnormally, and start again after a normal one', () => {
    const io = disk()
    expect(noteStart('/data', false, io)).toBe(0)
    expect(noteStart('/data', true, io)).toBe(1)
    expect(noteStart('/data', true, io)).toBe(2)
    expect(noteStart('/data', false, io)).toBe(0)
    noteStarted('/data', io)
    expect(noteStart('/data', true, io)).toBe(0)
    io.files[file] = 'nonsense'
    expect(noteStart('/data', true, io)).toBe(0)
  })

  it('say when the count cannot be kept', () => {
    const io = disk()
    io.write = () => {
      throw new Error('EROFS')
    }
    expect(noteStart('/data', false, io)).toBe(0)
    noteStarted('/data', io)
    expect(io.warnings).toHaveLength(2)
  })
})

describe('the box after two of them', () => {
  const deps = (response: number): RecoveryDeps & { copied: string[]; asked: ReturnType<typeof vi.fn> } => {
    const copied: string[] = []
    const asked = vi.fn(async () => ({ response }))
    return { ask: asked, asked, copy: (text) => void copied.push(text), copied, dataFolder: '/data', downloadPage: 'https://lucium.app/en/download/' }
  }

  it('is not shown after one', async () => {
    const d = deps(0)
    expect(await offerRecovery(1, d)).toBe('normal')
    expect(d.asked).not.toHaveBeenCalled()
  })

  it('starts without extensions, normally, or with the address copied', async () => {
    expect(await offerRecovery(2, deps(0))).toBe('without-extensions')
    expect(await offerRecovery(2, deps(1))).toBe('normal')
    const d = deps(2)
    expect(await offerRecovery(2, d)).toBe('without-extensions')
    expect(d.copied).toEqual(['https://lucium.app/en/download/'])
  })
})
