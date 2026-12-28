// What a new profile starts with, and what a file from elsewhere may not decide, for the two questions of the first launch.

import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { createInitialState, reduce } from '@shared/sidebar'
import { validOverlay } from './shell/ipc'
import { freshState, readState } from './store'

// ipc.ts reaches Electron only when a message arrives; the check under test is a pure function.
vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))

const ctx = { now: 1_000, newId: () => 'x' }

describe('the state of a new profile', () => {
  it('has its two questions to answer, with nothing they command turned on', () => {
    expect(freshState().settings).toMatchObject({ firstRunStep: 'choices', protectedVideos: false, webStoreUpdates: 'manual' })
  })

  it('leaves a profile made before as it was: no question, protected videos on', () => {
    const { firstRunStep: _step, protectedVideos: _videos, ...old } = createInitialState(ctx).settings
    const file = join(mkdtempSync(join(tmpdir(), 'lucium-first-run-')), 'state.json')
    writeFileSync(file, JSON.stringify({ ...createInitialState(ctx), settings: old }))
    const { state } = readState(file)
    expect(state.settings).toMatchObject({ firstRunStep: 'done', protectedVideos: true })
  })
})

describe('a state restored from a file', () => {
  it('decides neither the protected videos nor the step of the first launch of this installation', () => {
    const here = createInitialState(ctx)
    const file = { ...here, settings: { ...here.settings, protectedVideos: false, firstRunStep: 'choices' as const } }
    expect(reduce(here, { type: 'state/restore', state: file }, ctx).settings).toMatchObject({ protectedVideos: true, firstRunStep: 'done' })
  })
})

describe('the panels the interface may open', () => {
  it('include the guide, which the answer opens, and not the questions, which only a launch asks', () => {
    const store = { get: () => createInitialState(ctx) }
    expect(validOverlay({ panel: 'firstlaunch' }, store)).toBe(true)
    expect(validOverlay({ panel: 'launchchoices' }, store)).toBe(false)
  })
})
