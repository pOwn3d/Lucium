import { beforeEach, describe, expect, it } from 'vitest'
import { followWaitingVersion, forgetUpdateLooks, rememberUpdateLook, updateState } from './update-look'

const installer = (ready: boolean) => ({ isReady: () => ready, readyVersion: () => '1.1.23' })

beforeEach(() => forgetUpdateLooks())

describe('what the run knows of the updates', () => {
  it('is nothing before a look, up to date after one that found nothing, and nothing again once one is offered', () => {
    expect(updateState(null)).toBeNull()
    rememberUpdateLook('up-to-date')
    expect(updateState(installer(false))).toEqual({ kind: 'current', checkedAt: expect.any(Number), automatic: false })
    rememberUpdateLook('failed')
    expect(updateState(null)).toMatchObject({ kind: 'current' })
    rememberUpdateLook('available')
    expect(updateState(null)).toBeNull()
  })

  it('says the update that waits over anything else', () => {
    rememberUpdateLook('up-to-date')
    expect(updateState(installer(true))).toEqual({ kind: 'ready', version: '1.1.23' })
  })

  // The notice fades after 15 s and stops after three showings: the About window keeps saying that a version waits.
  it('keeps naming the version that waits, until a look finds nothing newer', () => {
    rememberUpdateLook('available', true, false, '1.1.31')
    expect(updateState(installer(false))).toEqual({ kind: 'available', version: '1.1.31' })
    rememberUpdateLook('failed', true)
    expect(updateState(null)).toEqual({ kind: 'available', version: '1.1.31' })
    rememberUpdateLook('up-to-date')
    expect(updateState(null)).toMatchObject({ kind: 'current' })
    rememberUpdateLook('available', false, false, '1.1.32')
    forgetUpdateLooks()
    expect(updateState(null)).toBeNull()
  })
})

describe('the version that waits, kept in the profile', () => {
  it('is taken back at launch while this copy is below it, and written at each change only', () => {
    const written: Array<string | null> = []
    followWaitingVersion('1.1.31', '1.1.30', (version) => written.push(version))
    expect(updateState(null)).toEqual({ kind: 'available', version: '1.1.31' })
    expect(written).toEqual([])
    rememberUpdateLook('available', true, false, '1.1.31')
    rememberUpdateLook('failed', true)
    expect(written).toEqual([])
    rememberUpdateLook('available', true, false, '1.1.32')
    rememberUpdateLook('up-to-date')
    expect(written).toEqual(['1.1.32', null])
  })

  it('is forgotten, and taken off the profile, once this copy has caught up with it', () => {
    for (const running of ['1.1.31', '1.1.32']) {
      forgetUpdateLooks()
      const written: Array<string | null> = []
      followWaitingVersion('1.1.31', running, (version) => written.push(version))
      expect(updateState(null)).toBeNull()
      expect(written, running).toEqual([null])
    }
  })
})
