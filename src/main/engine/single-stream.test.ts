import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { RESUME_FILE } from '@shared/download-resume'
import { PARALLEL_DOWNLOADS, applyDownloadStreams, singleStreamActive, type CommandLineSwitches } from './single-stream'

const switches = (initial: Record<string, string> = {}): CommandLineSwitches & { values: Record<string, string>; appended: number } => {
  const state = { values: { ...initial }, appended: 0 }
  return {
    ...state,
    get values() {
      return state.values
    },
    get appended() {
      return state.appended
    },
    getSwitchValue: (name) => state.values[name] ?? '',
    appendSwitch: (name, value = '') => {
      state.values[name] = value
      state.appended++
    }
  }
}

describe('applyDownloadStreams', () => {
  it('turns parallel downloads on when there is no record to protect, without dropping the features already on', () => {
    const fresh = switches()
    applyDownloadStreams({ userDataDir: '/data', exists: () => false, commandLine: fresh })
    expect(fresh.values).toEqual({ 'enable-features': PARALLEL_DOWNLOADS })
    const others = switches({ 'enable-features': 'SomethingElse' })
    applyDownloadStreams({ userDataDir: '/data', exists: () => false, commandLine: others })
    expect(others.values['enable-features']).toBe(`SomethingElse,${PARALLEL_DOWNLOADS}`)
  })

  it('never turns them on for a launch that records downloads', () => {
    const commandLine = switches()
    applyDownloadStreams({ userDataDir: '/data', exists: () => true, commandLine })
    expect(commandLine.values).toEqual({ 'disable-features': PARALLEL_DOWNLOADS })
  })

  it('answers no single stream when the file of records does not exist: one look at one file', () => {
    const looked: string[] = []
    const commandLine = switches()
    expect(applyDownloadStreams({ userDataDir: '/data', exists: (path) => (looked.push(path), false), commandLine })).toBe(false)
    expect(looked).toEqual([join('/data', RESUME_FILE)])
    expect(commandLine.values['disable-features']).toBeUndefined()
    expect(singleStreamActive()).toBe(false)
  })

  it('disables parallel downloads for the launch when the file exists', () => {
    const commandLine = switches()
    expect(applyDownloadStreams({ userDataDir: '/data', exists: () => true, commandLine })).toBe(true)
    expect(commandLine.values['disable-features']).toBe(PARALLEL_DOWNLOADS)
    expect(singleStreamActive()).toBe(true)
  })

  it('keeps the features that were already disabled, and does not add the same one twice', () => {
    const commandLine = switches({ 'disable-features': 'SomethingElse' })
    applyDownloadStreams({ userDataDir: '/data', exists: () => true, commandLine })
    expect(commandLine.values['disable-features']).toBe(`SomethingElse,${PARALLEL_DOWNLOADS}`)
    const already = switches({ 'disable-features': `${PARALLEL_DOWNLOADS},Other` })
    applyDownloadStreams({ userDataDir: '/data', exists: () => true, commandLine: already })
    expect(already.appended).toBe(0)
  })

  it('is forced for the engine test, without the file', () => {
    const commandLine = switches()
    expect(applyDownloadStreams({ userDataDir: '/data', exists: () => false, commandLine, force: true })).toBe(true)
    expect(commandLine.values['disable-features']).toBe(PARALLEL_DOWNLOADS)
  })

  it('forgets an earlier answer: the answer is the one of the last call', () => {
    applyDownloadStreams({ userDataDir: '/data', exists: () => true, commandLine: switches() })
    expect(singleStreamActive()).toBe(true)
    applyDownloadStreams({ userDataDir: '/data', exists: () => false, commandLine: switches() })
    expect(singleStreamActive()).toBe(false)
  })
})
