// What « Quelques réglages » sends (SYNCED_SETTING_KEYS) is said on both devices (AGENTS.md §5): the Mac's sentence names the reading themes, whose names
// leave with them, and the iPhone's counts every setting of the list.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { en } from './i18n-en'
import { es } from './i18n-es'
import { fr } from './i18n-fr'
import { SYNCED_SETTING_KEYS } from './sidebar-sync'

const catalogue = JSON.parse(readFileSync(join(__dirname, '../../ios/Lucium/Localizable.xcstrings'), 'utf8')) as {
  strings: Record<string, { localizations: Record<string, { stringUnit: { value: string } }> }>
}
const iphone = (language: string): string => catalogue.strings['sync.category.settings.detail']!.localizations[language]!.stringUnit.value

describe('what « Quelques réglages » is said to send', () => {
  it.each([
    ['fr', fr, /thèmes de lecture/, 'Neuf'],
    ['en', en, /reading themes/, 'Nine'],
    ['es', es, /temas de lectura/, 'Nueve']
  ] as const)('names the reading themes in %s, on the Mac and on the iPhone', (language, mac, themes, count) => {
    // One more setting in the list: the count of the iPhone, and both sentences, are to be written again.
    expect(SYNCED_SETTING_KEYS).toHaveLength(9)
    expect(mac['sync.category-settings-hint']).toMatch(themes)
    expect(iphone(language)).toMatch(themes)
    expect(iphone(language).startsWith(`${count} `)).toBe(true)
  })
})
