import { describe, expect, it, vi } from 'vitest'
import { keyringOfSnapshot, lacksKeyring, recordKeyring } from './keyring-state'

describe('the keyring of Linux', () => {
  it('is missing only on Linux with the engine’s own key', () => {
    expect(lacksKeyring('linux', () => 'basic_text')).toBe(true)
    expect(lacksKeyring('linux', () => 'gnome_libsecret')).toBe(false)
    const elsewhere = vi.fn(() => 'basic_text')
    expect(lacksKeyring('darwin', elsewhere)).toBe(false)
    expect(elsewhere).not.toHaveBeenCalled()
  })

  it('is told to the window only when it is missing', () => {
    recordKeyring('linux', () => 'kwallet6')
    expect(keyringOfSnapshot()).toEqual({})
    recordKeyring('linux', () => 'basic_text')
    expect(keyringOfSnapshot()).toEqual({ cookiesWithoutKeyring: true })
  })
})
