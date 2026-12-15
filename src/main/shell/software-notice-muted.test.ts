// « Ne plus me le dire » of the notice of software rendering (design handoff § 14) must go through the reducer of the state (src/shared/sidebar.ts), like every
// other setting: the preference is then clamped, saved with the state, told to the windows, and read back at the next launch. It is tested here with the real
// reducer and the real save and load, and by reading the wiring of the main process, which no test can start.

import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { createInitialState, parseSavedState, persistableState, reduce, type Ctx } from '@shared/sidebar'
import { SoftwareNotice, type NoticeHost } from './software-rendering'

const ctx = (): Ctx => ({ now: 1_000, newId: () => 'id' })

/** A notice tied to a state that only the reducer changes: what the main process does with its store. */
function noticeOn(first: ReturnType<typeof createInitialState>) {
  const facts = { state: first }
  const showToast = vi.fn<NoticeHost['showToast']>()
  const notice = new SoftwareNotice({
    muted: () => facts.state.settings.softwareNoticeMuted,
    mute: () => void (facts.state = reduce(facts.state, { type: 'settings/update', patch: { softwareNoticeMuted: true } }, ctx())),
    noticeWindow: () => ({ showToast }),
    restoreWindows: () => facts.state.settings.restoreWindows,
    restarted: false,
    restart: () => true,
    watchFocus: () => () => undefined
  })
  return { facts, showToast, notice }
}

describe('« Ne plus me le dire » of the notice of software rendering', () => {
  it('is written by the reducer when the cross is pressed, kept through a save and a load, and silences the notice of the next launch', () => {
    const first = noticeOn(createInitialState(ctx()))
    expect(first.facts.state.settings.softwareNoticeMuted).toBe(false)
    first.notice.offer()
    expect(first.showToast).toHaveBeenCalledTimes(1)
    first.showToast.mock.calls[0]![1]!.second!.run()
    expect(first.facts.state.settings.softwareNoticeMuted).toBe(true)

    const reopened = noticeOn(parseSavedState(JSON.stringify(persistableState(first.facts.state))))
    expect(reopened.facts.state.settings.softwareNoticeMuted).toBe(true)
    reopened.notice.offer()
    expect(reopened.showToast).not.toHaveBeenCalled()
  })

  it('is taken back by the same door (Settings › État de Lucium)', () => {
    const muted = reduce(createInitialState(ctx()), { type: 'settings/update', patch: { softwareNoticeMuted: true } }, ctx())
    const back = reduce(muted, { type: 'settings/update', patch: { softwareNoticeMuted: false } }, ctx())
    expect(back.settings.softwareNoticeMuted).toBe(false)
    expect(parseSavedState(JSON.stringify(persistableState(back))).settings.softwareNoticeMuted).toBe(false)
  })

  it('is set, in the code of the application, only by a `settings/update` of the store, never by a write of its own', () => {
    const wiring = readFileSync(new URL('../index.ts', import.meta.url), 'utf8')
    expect(wiring).toMatch(/mute: \(\) => store\.dispatch\(\{ type: 'settings\/update', patch: \{ softwareNoticeMuted: true \} \}\)/)
    const settingsPage = readFileSync(new URL('../../renderer/EngineStatus.tsx', import.meta.url), 'utf8')
    expect(settingsPage).toMatch(/dispatch\(\{ type: 'settings\/update', patch: \{ softwareNoticeMuted: false \} \}\)/)
    // No module assigns the field behind the reducer's back.
    const modules = ['../index.ts', './software-rendering.ts', '../store.ts', '../../renderer/EngineStatus.tsx'].map((path) => readFileSync(new URL(path, import.meta.url), 'utf8'))
    for (const source of modules) expect(source).not.toMatch(/softwareNoticeMuted\s*=[^=]/)
  })
})
