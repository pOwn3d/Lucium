import { beforeEach, describe, expect, it } from 'vitest'
import { forgetUpdateLooks, rememberUpdateLook, updateState } from './update-look'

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
})
