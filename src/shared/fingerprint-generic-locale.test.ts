import { describe, expect, it } from 'vitest'
import { cleanFingerprintSettings, genericLocaleFor, genericLocaleOn } from './fingerprint'
import { defaultSettings, type Settings } from './model'

// The generic time zone and language of the strict mode: which documents get them, and how the option is read from a saved file.
const settings = (patch: Partial<Settings> = {}): Settings => ({ ...defaultSettings(), reduceFingerprint: true, fingerprintStrict: true, fingerprintGenericLocale: true, ...patch })

describe('the generic time zone and language', () => {
  it('are off by default, and asked for only with the protection, its strict mode and the option', () => {
    expect(genericLocaleOn(defaultSettings())).toBe(false)
    expect(genericLocaleOn(settings())).toBe(true)
    expect([genericLocaleOn(settings({ reduceFingerprint: false })), genericLocaleOn(settings({ fingerprintStrict: false })), genericLocaleOn(settings({ fingerprintGenericLocale: false }))]).toEqual([false, false, false])
  })

  it('go to the protected web pages only: not to a site in the list, one the site panel switched off, nor a page that is not a web page', () => {
    const s = settings({ fingerprintExceptions: ['left.example'], blockExceptions: ['panel.example'] })
    expect(genericLocaleFor(s, 'https://news.example/a')).toBe(true)
    expect(genericLocaleFor(s, 'https://www.left.example/')).toBe(false)
    expect(genericLocaleFor(s, 'https://panel.example/')).toBe(false)
    expect([genericLocaleFor(s, 'lucium://settings'), genericLocaleFor(s, 'file:///tmp/a.html'), genericLocaleFor(s, ''), genericLocaleFor(s, null)]).toEqual([false, false, false, false])
  })

  it('are on in a saved file only when the option is exactly true', () => {
    const read = (value: unknown): boolean => cleanFingerprintSettings({ ...defaultSettings(), fingerprintGenericLocale: value as boolean }).fingerprintGenericLocale
    expect([read(true), read('yes'), read(1), read(undefined), read(false)]).toEqual([true, false, false, false, false])
  })
})
