import { describe, expect, it, vi } from 'vitest'
import { canWrite, offerMoveToApplications, runsFromImage, type MoveDeps } from './applications-folder'

describe('a copy no update can replace', () => {
  it('counts a path that cannot be written as not writable', () => {
    expect(canWrite('/nowhere/Lucium.app')).toBe(false)
  })

  it('is translocated, or on a volume that cannot be written', () => {
    const readOnly = () => false
    expect(runsFromImage('/Volumes/Lucium 1.2.3/Lucium.app/Contents/MacOS/Lucium', readOnly)).toBe(true)
    expect(runsFromImage('/private/var/folders/x/T/AppTranslocation/1/d/Lucium.app/Contents/MacOS/Lucium', () => true)).toBe(true)
    expect(runsFromImage('/Volumes/SSD/Applications/Lucium.app/Contents/MacOS/Lucium', () => true)).toBe(false)
    expect(runsFromImage('/Applications/Lucium.app/Contents/MacOS/Lucium', readOnly)).toBe(false)
  })
})

function deps(response: number, over: Partial<MoveDeps> = {}) {
  return { ask: vi.fn(async () => ({ response })), askNow: vi.fn(() => 1), move: vi.fn(() => true), showError: vi.fn(), log: vi.fn(), ...over }
}

describe('the offer to move', () => {
  it('moves only on a yes', async () => {
    const no = deps(1)
    await offerMoveToApplications(no)
    expect(no.move).not.toHaveBeenCalled()
    const yes = deps(0)
    await offerMoveToApplications(yes)
    expect(yes.move).toHaveBeenCalledTimes(1)
  })

  it('replaces the installed copy only on a second yes, never while it runs', async () => {
    const answers: boolean[] = []
    const d = deps(0, {
      move: vi.fn((handler) => {
        answers.push(handler('exists'), handler('existsAndRunning'))
        return false
      })
    })
    await offerMoveToApplications(d)
    expect(answers).toEqual([false, false])
    expect(d.showError).toHaveBeenCalledTimes(1)
  })

  it('says why a move failed', async () => {
    const d = deps(0, {
      move: vi.fn(() => {
        throw new Error('EPERM')
      })
    })
    await offerMoveToApplications(d)
    expect(d.showError).toHaveBeenCalledWith(expect.any(String), 'EPERM')
    expect(d.log).toHaveBeenCalled()
  })
})
