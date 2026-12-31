// @vitest-environment happy-dom
// The list of the sites of the floating window in the settings (boards L02 and L03).

import { act, createElement, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { t } from '@shared/i18n'
import { FloatingSites, UNDO_MS } from './FloatingSites'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const roots: Array<() => void> = []
afterEach(() => {
  for (const unmount of roots.splice(0)) unmount()
  vi.useRealTimers()
})

function draw(initial: string[]) {
  const saved: string[][] = []
  function List() {
    const [sites, setSites] = useState(initial)
    return createElement(FloatingSites, { sites, onChange: (next: string[]) => (saved.push(next), setSites(next)) })
  }
  const host = document.body.appendChild(document.createElement('div'))
  const root = createRoot(host)
  act(() => root.render(createElement(List)))
  roots.push(() => act(() => root.unmount()))
  const input = host.querySelector('input')!
  const type = (value: string) =>
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
  const key = (name: string) => {
    const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })
    act(() => void input.dispatchEvent(event))
    return event
  }
  const message = () => host.querySelector('#floating-sites-message')!.textContent
  const names = () => [...host.querySelectorAll('.floating-sites-name')].map((node) => node.textContent)
  return { host, input, saved, type, key, message, names }
}

describe('the sites of the floating window', () => {
  it('says why the list is empty', () => {
    expect(draw([]).host.textContent).toContain(t('floating-site.vide'))
  })

  it('says what will be kept of a pasted address, then adds that on Enter', () => {
    const list = draw(['meet.google.com'])
    list.type('https://zoom.us/j/8812345?pwd=abc')
    expect(list.message()).toBe(t('floating-site.sera-ajoute', { site: 'zoom.us' }))
    list.key('Enter')
    expect(list.saved).toEqual([['meet.google.com', 'zoom.us']])
    expect(list.input.value).toBe('')
  })

  it('says a refusal on sending only, and takes it back as soon as the field is corrected', () => {
    const list = draw(['zoom.us'])
    list.type('meet google')
    expect(list.message()).toBe('')
    list.key('Enter')
    expect(list.message()).toBe(t('floating-site.invalide'))
    expect(list.input.getAttribute('aria-invalid')).toBe('true')
    list.type('meet.google')
    expect(list.input.getAttribute('aria-invalid')).toBe('false')
    list.type('zoom.us')
    list.key('Enter')
    expect(list.message()).toBe(t('floating-site.doublon', { site: 'zoom.us' }))
    expect(list.saved).toEqual([])
  })

  it('empties the field on Escape, and leaves an Escape on an empty field to the window', () => {
    const list = draw([])
    list.type('zoom')
    expect(list.key('Escape').defaultPrevented).toBe(true)
    expect(list.input.value).toBe('')
    expect(list.key('Escape').defaultPrevented).toBe(false)
  })

  it('takes a site out at once and offers « Annuler » for five seconds, at its place', () => {
    vi.useFakeTimers()
    const list = draw(['a.example', 'b.example', 'c.example'])
    const remove = () => act(() => list.host.querySelector<HTMLButtonElement>(`[aria-label="${t('settings.retirer-name', { name: 'b.example' })}"]`)!.click())
    const undo = () => [...list.host.querySelectorAll('button')].find((button) => button.textContent === t('floating-site.annuler'))
    remove()
    expect(list.saved.at(-1)).toEqual(['a.example', 'c.example'])
    expect(list.host.querySelectorAll('li')[1]!.textContent).toContain(t('floating-site.retire', { site: 'b.example' }))
    act(() => undo()!.click())
    expect(list.saved.at(-1)).toEqual(['a.example', 'b.example', 'c.example'])
    remove()
    act(() => void vi.advanceTimersByTime(UNDO_MS - 1))
    expect(undo()).toBeDefined()
    act(() => void vi.advanceTimersByTime(1))
    expect(undo()).toBeUndefined()
    expect(list.names()).toEqual(['a.example', 'c.example'])
  })
})

describe('the card of the sites', () => {
  it('holds the list and the field that fills it, under a title that stands alone', () => {
    for (const sites of [[], ['zoom.us']]) {
      const { host } = draw(sites)
      expect(host.querySelector('.floating-sites-head')!.textContent).toBe(t('floating-site.sites'))
      expect(host.querySelector('.floating-sites-card input')).toBeTruthy()
      expect(host.querySelector('.floating-sites-card')!.querySelector('.floating-sites-list, .floating-sites-empty')).toBeTruthy()
      expect(host.querySelector('.floating-sites-note')!.textContent).toBe(t('floating-site.sites-aide'))
    }
  })
})
