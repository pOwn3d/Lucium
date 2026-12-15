import { afterEach, describe, expect, it, vi } from 'vitest'
import { OpenedCommunityFile } from './community-open'

afterEach(() => vi.restoreAllMocks())

const PATH = '/Users/me/Downloads/calme.lucium-boost'
function slot(locked = false) {
  const shown = vi.fn()
  const file = new OpenedCommunityFile()
  const connect = (): void => file.connect({ isAppLocked: () => locked, showSettings: shown })
  return { file, shown, connect }
}

describe('a Tweak file the system opened with Lucium', () => {
  it('opens the settings and waits there for the page, which takes it once', () => {
    const { file, shown, connect } = slot()
    connect()
    expect(file.offer(PATH)).toBe(true)
    expect(shown).toHaveBeenCalledTimes(1)
    expect(file.take()).toBe(PATH)
    expect(file.take()).toBeNull()
  })

  it('arrives before the windows exist (the cold start of macOS): it waits, then the settings open once they do', () => {
    const { file, shown, connect } = slot()
    expect(file.offer(PATH)).toBe(true)
    expect(shown).not.toHaveBeenCalled()
    connect()
    expect(shown).toHaveBeenCalledTimes(1)
    expect(file.take()).toBe(PATH)
  })

  it('keeps the last one when two arrive', () => {
    const { file, connect } = slot()
    connect()
    file.offer(PATH)
    file.offer('/Users/me/autre.lucium-boost')
    expect(file.take()).toBe('/Users/me/autre.lucium-boost')
  })

  it.each([['another extension', '/Users/me/page.html'], ['a relative path', 'calme.lucium-boost'], ['a network share', '//nas/s/calme.lucium-boost'], ['a network share of Windows', '\\\\nas\\s\\calme.lucium-boost'], ['not a text', 5]])('refuses %s: nothing waits, nothing opens', (_what, path) => {
    const { file, shown, connect } = slot()
    connect()
    expect(file.offer(path)).toBe(false)
    expect(shown).not.toHaveBeenCalled()
    expect(file.take()).toBeNull()
  })

  it('is dropped, with a line in the log, while the application is locked', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { file, shown, connect } = slot(true)
    connect()
    file.offer(PATH)
    expect(shown).not.toHaveBeenCalled()
    expect(file.take()).toBeNull()
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('locked'))
  })
})
