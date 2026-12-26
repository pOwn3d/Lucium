import { describe, expect, it } from 'vitest'
import { AltTap } from './alt-tap'

const down = (key: string, more: object = {}) => ({ type: 'keyDown', key, ...more })
const up = (key: string) => ({ type: 'keyUp', key })

describe('Alt pressed and released alone', () => {
  const fired = (...inputs: Array<{ type: string; key: string }>): boolean[] => {
    const tap = new AltTap()
    return inputs.map((input) => tap.key(input))
  }

  it('fires at the release, once, a held key repeating', () => {
    expect(fired(down('Alt'), down('Alt', { isAutoRepeat: true }), up('Alt'), up('Alt'))).toEqual([false, false, true, false])
  })

  it('does not fire after another key, with another modifier, with AltGr, or without its press', () => {
    for (const inputs of [
      [down('Alt'), down('ArrowLeft'), up('ArrowLeft'), up('Alt')],
      [down('Alt', { shift: true }), up('Alt')],
      [down('Alt', { control: true }), up('Alt')],
      [down('Alt', { meta: true }), up('Alt')],
      [down('AltGraph'), up('AltGraph')],
      [down('Alt'), down('Tab'), down('Alt', { isAutoRepeat: true }), up('Alt')],
      [up('Alt')]
    ]) expect(fired(...inputs).includes(true), JSON.stringify(inputs)).toBe(false)
  })

  it('does not fire once cancelled (a click, the window left)', () => {
    const tap = new AltTap()
    tap.key(down('Alt'))
    tap.cancel()
    expect(tap.key(up('Alt'))).toBe(false)
  })
})
