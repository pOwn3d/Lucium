// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { greyDisabledActions } from './disabled-actions'

describe('greyDisabledActions', () => {
  it('marks the buttons the update says are switched off, and takes the mark away again', () => {
    vi.useFakeTimers()
    const list = document.createElement('browser-action-list')
    const root = list.attachShadow({ mode: 'open' })
    const button = document.createElement('button')
    button.id = 'abc'
    const tokens = new Set<string>()
    Object.defineProperty(button, 'part', { value: { toggle: (name: string, on: boolean) => void (on ? tokens.add(name) : tokens.delete(name)) } })
    root.appendChild(button)
    document.body.appendChild(list)
    let update: (state: { actions: Array<{ id: string; disabled?: boolean }> }) => void = () => {}
    greyDisabledActions(document, { addEventListener: (_name, listener) => void (update = listener) })
    update({ actions: [{ id: 'abc', disabled: true }, { id: 'absent', disabled: true }] })
    vi.runAllTimers()
    expect([...tokens]).toEqual(['disabled'])
    expect(button.getAttribute('aria-disabled')).toBe('true')
    update({ actions: [{ id: 'abc' }] })
    vi.runAllTimers()
    expect([...tokens]).toEqual([])
    expect(button.hasAttribute('aria-disabled')).toBe(false)
    vi.useRealTimers()
  })

  it('does nothing where there is no bridge', () => {
    expect(() => greyDisabledActions(document, undefined)).not.toThrow()
  })
})
