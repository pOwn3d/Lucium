import { describe, expect, it } from 'vitest'
import { windowGate } from './window-gate'

describe('windowGate', () => {
  it('gives the slot to the last window, and back to the one before when it goes', () => {
    const gate = windowGate<string>()
    const main = {}
    const privateWindow = {}
    gate.set('main', main)
    gate.set('private', privateWindow)
    expect(gate.get()).toBe('private')
    gate.release(privateWindow)
    expect(gate.get()).toBe('main')
    gate.release(main)
    expect(gate.get()).toBeNull()
  })

  it('moves a window that gives its gate again to the top, and empties for all once the feature is off', () => {
    const gate = windowGate<string>()
    const main = {}
    gate.set('main', main)
    gate.set('private', {})
    gate.set('main again', main)
    expect(gate.get()).toBe('main again')
    gate.set(null, main)
    expect(gate.get()).toBeNull()
  })
})
