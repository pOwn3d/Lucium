// The extension of Shortcuts (native/shortcuts/) and the application say the same things: the names of the pasteboard, the refusals, the actions
// and the texts in three languages. Reads the sources; builds nothing.

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { SHORTCUT_CONFIRM_MS, SHORTCUT_REPLY_PREFIX } from '@shared/shortcuts'

const read = (path: string): string => readFileSync(fileURLToPath(new URL(`../../${path}`, import.meta.url)), 'utf8')
const swift = read('native/shortcuts/main.swift')
const strings = (language: string): Map<string, string> =>
  new Map([...read(`native/shortcuts/${language}.lproj/Localizable.strings`).matchAll(/^"(.+?)" = "(.*)";$/gm)].map((line) => [line[1]!, line[2]!]))
const english = strings('en')

describe('the extension of the Shortcuts actions', () => {
  it('names the pasteboard as the application does, and waits longer than the box stays', () => {
    expect(swift).toContain(`let replyPrefix = "${SHORTCUT_REPLY_PREFIX}"`)
    expect(read('native/shortcuts/reply.m')).toContain(`#define PREFIX @"${SHORTCUT_REPLY_PREFIX}"`)
    expect(Number(/let replyWait: TimeInterval = (\d+)/.exec(swift)![1]) * 1000).toBeGreaterThan(SHORTCUT_CONFIRM_MS)
  })

  it('has the same texts in the three languages, and one for each it asks for', () => {
    for (const language of ['fr', 'es']) {
      const other = strings(language)
      expect([...other.keys()].sort(), language).toEqual([...english.keys()].sort())
      for (const [key, text] of other) expect(text.trim(), `${language} ${key}`).not.toBe('')
    }
    const asked = [...swift.matchAll(/"((?:open|newTab|read|tab|error|focus)\.[^"]*)"/g)].map((match) => match[1]!.replace('\\(\\.$address)', '${address}'))
    expect([...new Set(asked)].sort()).toEqual([...english.keys()].sort())
  })

  it('lets a Focus neither launch Lucium nor bring it in front', () => {
    const perform = /struct SpaceFocusFilter: SetFocusFilterIntent \{[\s\S]*?func perform\(\)[^\n]*\{\n([\s\S]*?)\n  \}/.exec(swift)![1]!
    expect(perform).toMatch(/guard [^\n]*luciumIsRunning\(\) else \{ return \.result\(\) \}[\s\S]*ask\("focus"/)
    expect(perform).toMatch(/ask\("focus"[^)\n]*activates: false\)/)
  })

  it('is sandboxed and granted nothing else: no network, no file', () => {
    const keys = [...read('native/shortcuts/entitlements.plist').matchAll(/<key>([^<]+)<\/key>/g)].map((match) => match[1])
    expect(keys).toEqual(['com.apple.security.app-sandbox'])
  })

  it('is an App Intents extension of the application', () => {
    const plist = read('native/shortcuts/Info.plist')
    expect(plist).toContain('<string>app.lucium.browser.shortcuts</string>')
    expect(plist).toContain('<string>com.apple.appintents-extension</string>')
  })
})
