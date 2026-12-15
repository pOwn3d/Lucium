import { describe, expect, it } from 'vitest'
import { opensMenu } from './menu-key'

describe('opensMenu', () => {
  it('takes the Menu key and Shift+F10', () => {
    expect(opensMenu({ key: 'ContextMenu' })).toBe(true)
    expect(opensMenu({ key: 'F10', shiftKey: true })).toBe(true)
  })

  it('leaves a plain F10 and the other keys alone', () => {
    expect(opensMenu({ key: 'F10', shiftKey: false })).toBe(false)
    expect(opensMenu({ key: 'F10' })).toBe(false)
    expect(opensMenu({ key: 'Enter' })).toBe(false)
    expect(opensMenu({ key: 'F2', shiftKey: true })).toBe(false)
  })
})
