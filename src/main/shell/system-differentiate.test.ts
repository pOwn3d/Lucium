import { afterEach, describe, expect, it, vi } from 'vitest'
import { DISPLAY_OPTIONS_NOTIFICATION, SystemDifferentiate, systemDifferentiateSource } from './system-differentiate'

afterEach(() => vi.restoreAllMocks())

function system() {
  const state = { asked: false, updated: new Set<() => void>(), notified: new Map<number, { event: string; callback: () => void }>() }
  const source = systemDifferentiateSource({
    theme: {
      get shouldDifferentiateWithoutColor() {
        return state.asked
      },
      on: (_event, listener) => state.updated.add(listener),
      removeListener: (_event, listener) => state.updated.delete(listener)
    },
    preferences: {
      subscribeWorkspaceNotification: (event, callback) => (state.notified.set(1, { event, callback }), 1),
      unsubscribeWorkspaceNotification: (id) => void state.notified.delete(id)
    }
  })
  return { state, source }
}

describe('the system setting « differentiate without colour »', () => {
  it('is read at launch and followed, by the notification of macOS and by nativeTheme', () => {
    const { state, source } = system()
    const service = new SystemDifferentiate()
    const told = vi.fn()
    service.onChange(told)
    state.asked = true
    service.start(source)
    expect(service.isAsked()).toBe(true)
    expect(state.notified.get(1)!.event).toBe(DISPLAY_OPTIONS_NOTIFICATION)
    state.asked = false
    state.notified.get(1)!.callback()
    expect(service.isAsked()).toBe(false)
    state.asked = true
    for (const listener of state.updated) listener()
    expect(service.isAsked()).toBe(true)
    expect(told).toHaveBeenCalledTimes(3)
    service.stop()
    expect(state.updated.size + state.notified.size).toBe(0)
    expect(service.isAsked()).toBe(false)
  })

  it('keeps the drawing and says so when the answer cannot be read', () => {
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const service = new SystemDifferentiate()
    let broken = false
    service.start({ read: () => { if (broken) throw new Error('no'); return true }, watch: () => () => {} })
    broken = true
    service.refresh()
    expect(service.isAsked()).toBe(true)
    expect(warned).toHaveBeenCalled()
  })
})
