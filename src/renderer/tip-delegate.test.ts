// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TOOLTIP } from '@shared/ipc'
import { installTips } from './tip-delegate'
import { hideTooltip } from './tooltip'

const tooltip = vi.fn()
vi.mock('./api', () => ({ api: () => ({ tooltip }) }))

let stop: () => void
const put = (html: string): HTMLElement => {
  document.body.innerHTML = html
  return document.body.querySelector<HTMLElement>('#it')!
}
const place = (el: Element, box: { left: number; top: number; right: number; bottom: number }): void => {
  el.getBoundingClientRect = () => ({ ...box, x: box.left, y: box.top, width: box.right - box.left, height: box.bottom - box.top }) as DOMRect
}
const over = (el: Element): void => void el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
const rest = (el: Element): void => {
  over(el)
  vi.advanceTimersByTime(TOOLTIP.delayMs)
}
const cut = (el: Element): void => {
  Object.defineProperty(el, 'scrollWidth', { value: 300 })
  Object.defineProperty(el, 'clientWidth', { value: 100 })
}
const shown = (): unknown => tooltip.mock.calls.at(-1)?.[0]

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(1_000_000)
  tooltip.mockClear()
  stop = installTips()
})
afterEach(() => {
  stop()
  hideTooltip()
  vi.useRealTimers()
  document.body.innerHTML = ''
})

describe('the one tooltip of the window', () => {
  it('draws the title of whatever the pointer rests on, after the wait, and the system draws nothing meanwhile', () => {
    const el = put('<button id="it" title="Recharger"><i></i></button>')
    place(el, { left: 10, right: 30, top: 5, bottom: 25 })
    over(el.firstElementChild!)
    expect(el.getAttribute('title')).toBe('')
    expect(tooltip).not.toHaveBeenCalled()
    vi.advanceTimersByTime(TOOLTIP.delayMs)
    expect(shown()).toEqual({ text: 'Recharger', x: 20, y: 25, side: 'under', top: 5 })
    over(document.body)
    expect(shown()).toBeNull()
    expect(el.getAttribute('title')).toBe('Recharger')
  })

  it('does not give back a title the control has lost meanwhile (a sleeping tab that woke)', () => {
    const el = put('<span id="it" title="En veille"></span>')
    rest(el)
    el.removeAttribute('title')
    over(document.body)
    expect(el.hasAttribute('title')).toBe(false)
  })

  it('goes from a control to the one inside it', () => {
    const el = put('<div title="La ligne"><button id="it" title="Le bouton"></button></div>')
    rest(el.parentElement!)
    expect(shown()).toMatchObject({ text: 'La ligne' })
    rest(el)
    expect(shown()).toMatchObject({ text: 'Le bouton' })
  })

  it('opens over the strip that keeps its names clear', () => {
    const el = put('<div id="strip" data-tip-above><button id="it" data-tip="Fichiers"></button></div>')
    place(el, { left: 10, right: 30, top: 705, bottom: 725 })
    place(el.parentElement!, { left: 0, right: 200, top: 700, bottom: 740 })
    rest(el)
    expect(shown()).toEqual({ text: 'Fichiers', x: 20, y: 700, side: 'above' })
  })

  it('draws the second line of a title as the quieter one, and leaves a page of text to the system', () => {
    rest(put('<i id="it" title="Un site\nexemple.fr"></i>'))
    expect(shown()).toMatchObject({ text: 'Un site', detail: 'exemple.fr' })
    tooltip.mockClear()
    const long = put(`<i id="it" title="${'mot '.repeat(200)}"></i>`)
    rest(long)
    expect(tooltip).not.toHaveBeenCalledWith(expect.objectContaining({ text: expect.any(String) }))
    expect(long.getAttribute('title')).not.toBe('')
  })

  it('goes at a press, at a scroll and when the pointer leaves the window', () => {
    for (const event of [new MouseEvent('mousedown', { bubbles: true }), new Event('scroll'), new MouseEvent('mouseout', { bubbles: true, relatedTarget: null })]) {
      const el = put('<button id="it" title="Recharger"></button>')
      rest(el)
      expect(shown()).toMatchObject({ text: 'Recharger' })
      el.dispatchEvent(event)
      expect(shown()).toBeNull()
      over(document.body)
    }
  })

  it('says it at once to the keyboard, and the title stays for a screen reader', () => {
    const el = put('<button id="it" title="Recharger"></button>')
    const matches = el.matches.bind(el)
    vi.spyOn(el, 'matches').mockImplementation((selector: string) => selector === ':focus-visible' || matches(selector))
    el.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
    expect(shown()).toMatchObject({ text: 'Recharger' })
    expect(el.getAttribute('title')).toBe('Recharger')
    el.dispatchEvent(new FocusEvent('focusout', { bubbles: true }))
    expect(shown()).toBeNull()
  })
})

describe('a name cut by its row', () => {
  it('shows the whole of it, and nothing when it fits', () => {
    const el = put('<div><span id="it" style="text-overflow: ellipsis">Un très long nom de fichier.pdf</span></div>')
    rest(el)
    expect(tooltip).not.toHaveBeenCalled()
    cut(el)
    over(document.body)
    rest(el)
    expect(shown()).toMatchObject({ text: 'Un très long nom de fichier.pdf' })
  })
  it('says nothing for a row whose card shows the whole title, unless the row has none', () => {
    const el = put('<div data-carded="yes"><span id="it" style="text-overflow: ellipsis">Un onglet</span></div>')
    cut(el)
    rest(el)
    expect(tooltip).not.toHaveBeenCalled()
    const folder = put('<div data-carded="yes"><p data-carded="no"><span id="it" style="text-overflow: ellipsis">Un dossier</span></p></div>')
    cut(folder)
    rest(folder)
    expect(shown()).toMatchObject({ text: 'Un dossier' })
  })
})

describe('in a window the shell draws no capsule for', () => {
  it('draws it in the page, out of the reading of a screen reader, and takes it away', () => {
    stop()
    stop = installTips({ inPage: true })
    const el = put('<button id="it" title="Effacer <b>tout</b>"></button>')
    rest(el)
    const tip = document.querySelector('.page-tip')!
    expect(tip.textContent).toBe('Effacer <b>tout</b>')
    expect(tip.querySelector('b')).toBeNull()
    expect(tip.getAttribute('aria-hidden')).toBe('true')
    over(document.body)
    expect(document.querySelector('.page-tip')).toBeNull()
    expect(tooltip).not.toHaveBeenCalled()
  })
})
