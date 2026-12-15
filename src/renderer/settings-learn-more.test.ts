// @vitest-environment happy-dom
// « En savoir plus » on a row of the Settings, a switch or any other row, and on a group (settings-parts.tsx, `LearnMore`): the row says one line of help,
// the rest of what it told waits behind the « i » of 20 px at the right of its name, and opens in a popover of 300 px (SPEC § 8.3). The button says what it
// is about to a screen reader, opens and closes the popover, and never flips the switch of the row; the search still reads the text, as the long text of
// the row. The lines of « Fonctions en option » keep the text button (`MoreText`).

import { createElement, act, type ReactElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import { click, mount, type Mounted } from './dom.test-support'
import { collectUnits } from './settings-filter'
import { Check, Group, helpOf, LearnMore, MoreText, Row } from './settings-parts'
import settingsCss from './settings.css?raw'

let mounted: Mounted | null = null
afterEach(() => {
  mounted?.unmount()
  mounted = null
})
setLanguage('fr')

const LONG = 'Le texte entier : le mécanisme, les limites et les cas à part, qui ne tiennent pas sur une ligne.'

function draw(element: ReactElement): HTMLElement {
  mounted = mount(element)
  return mounted.container
}

/** The « i » of « En savoir plus » of a part, and the popover it opens (null while it is closed). */
function learnMore(root: HTMLElement): { toggle: HTMLButtonElement; popover: HTMLElement | null } {
  return { toggle: root.querySelector<HTMLButtonElement>('button.pref-learn')!, popover: root.querySelector<HTMLElement>('.lu-popover') }
}

/** What a screen reader says for an element named by `aria-labelledby`. */
const nameOf = (root: HTMLElement, el: Element): string =>
  (el.getAttribute('aria-labelledby') ?? '')
    .split(' ')
    .map((id) => root.querySelector(`#${CSS.escape(id)}`)?.textContent ?? '')
    .join(' ')

const press = (target: Element, type: string, init: KeyboardEventInit = {}): void => {
  act(() => void target.dispatchEvent(new KeyboardEvent(type, { bubbles: true, cancelable: true, ...init })))
}

describe('« En savoir plus » on a switch', () => {
  it('shows the one line of help and keeps the rest behind the « i », which opens a popover and closes it again, without flipping the switch', async () => {
    const onChange = vi.fn()
    const root = draw(createElement(Check, { settingKey: 'historyOff', label: 'Garder l’historique', hint: 'Une ligne.', more: LONG, checked: true, onChange }))
    const { toggle } = learnMore(root)
    expect(root.querySelector('.pref-hint')?.textContent).toBe('Une ligne.')
    // The button is the « i » (an icon, named in words for a screen reader), and the text is not in the page's flow.
    expect([toggle.textContent, toggle.getAttribute('aria-expanded'), toggle.querySelector('svg') !== null, learnMore(root).popover]).toEqual([t('settings.en-savoir-plus'), 'false', true, null])
    expect(root.querySelector('.pref-more-toggle')).toBeNull()
    expect(nameOf(root, toggle)).toBe(`${t('settings.en-savoir-plus')} Garder l’historique`)
    await click(toggle)
    const popover = learnMore(root).popover!
    expect([toggle.getAttribute('aria-expanded'), popover.getAttribute('role'), popover.querySelector('h2')?.textContent, popover.querySelector('.pref-learn-body')?.textContent]).toEqual(['true', 'dialog', 'Garder l’historique', LONG])
    // Escape closes it, and the button has the focus back.
    press(popover, 'keydown', { key: 'Escape' })
    expect([toggle.getAttribute('aria-expanded'), learnMore(root).popover]).toEqual(['false', null])
    expect(onChange).not.toHaveBeenCalled()
    // The name of the row is the label of its switch: a click on it still flips it.
    await click(root.querySelector<HTMLLabelElement>('label[for]')!)
    expect(onChange).toHaveBeenCalledWith(false)
  })

  it('closes on a click outside, and a click on the « i » while it is open closes it instead of opening it again', async () => {
    const root = draw(createElement(Row, { label: 'Moteur', hint: 'Une ligne.', more: LONG }))
    const { toggle } = learnMore(root)
    await click(toggle)
    expect(learnMore(root).popover).not.toBeNull()
    press(document.body, 'pointerdown')
    expect(learnMore(root).popover).toBeNull()
    await click(toggle)
    expect(learnMore(root).popover).not.toBeNull()
    // The pointer goes down on the « i » (the popover leaves at once, as for any click outside), then the click arrives: it must not open it again.
    press(toggle, 'pointerdown')
    await click(toggle)
    expect(learnMore(root).popover).toBeNull()
  })

  it('gives a screen reader the line of help with the switch, not the text behind the « i »', () => {
    const root = draw(createElement(Check, { label: 'Nom', hint: 'Une ligne.', more: LONG, checked: false, onChange: () => undefined }))
    const input = root.querySelector('input[role="switch"]')!
    expect(input.getAttribute('aria-describedby')!.split(' ').map((id) => root.querySelector(`#${CSS.escape(id)}`)?.textContent)).toEqual(['Une ligne.'])
  })

  it('draws a switch with nothing more as before: no button', () => {
    const root = draw(createElement(Check, { label: 'Nom', hint: 'Une ligne.', more: '', checked: false, onChange: () => undefined }))
    expect(root.querySelector('.pref-learn, .pref-more-toggle')).toBeNull()
    expect(root.querySelector('label.pref-row')).not.toBeNull()
  })
})

describe('« En savoir plus » on another row and on a group', () => {
  it('names the row it is about, and opens a paragraph each', async () => {
    const root = draw(createElement(Row, { label: 'Moteur de recherche', hint: 'Une ligne.', more: ['Premier.', 'Second.'] }))
    const { toggle } = learnMore(root)
    expect(nameOf(root, toggle)).toBe(`${t('settings.en-savoir-plus')} Moteur de recherche`)
    await click(toggle)
    expect([...learnMore(root).popover!.querySelectorAll('p')].map((p) => p.textContent)).toEqual(['Premier.', 'Second.'])
  })

  it('puts one « i » on the title of a group, named by the title, and keeps its one line of note', async () => {
    const root = draw(createElement(Group, { title: 'Verrouillage', footnote: 'Une ligne.', more: LONG, children: createElement(Row, { label: 'Ligne' }) }))
    const { toggle } = learnMore(root)
    expect(root.querySelector('p.pref-note')?.textContent).toBe('Une ligne.')
    expect(toggle.closest('h3')).not.toBeNull()
    expect(nameOf(root, toggle)).toBe(`${t('settings.en-savoir-plus')} Verrouillage`)
    expect(root.querySelectorAll('button.pref-learn')).toHaveLength(1)
    await click(toggle)
    expect(learnMore(root).popover?.querySelector('h2')?.textContent).toBe('Verrouillage')
  })

  it('writes no count after the title of a group (SPEC § 8.3)', () => {
    const root = draw(createElement(Group, { title: 'Langue', children: [createElement(Row, { key: 'a', label: 'Un', settingKey: 'historyOff' }), createElement(Row, { key: 'b', label: 'Deux', settingKey: 'warnBeforeQuitting' })] }))
    expect(root.querySelector('h3 .pref-title')?.textContent).toBe('Langue')
    expect(root.querySelector('h3')?.textContent).toBe('Langue')
    expect(root.querySelector('.pref-count')).toBeNull()
  })

  it('draws nothing for a text that is empty', () => {
    expect(draw(createElement(LearnMore, { more: ['', ''], title: 'x' })).textContent).toBe('')
  })
})

describe('the lines of « Fonctions en option »', () => {
  it('keep the text button, which unfolds the text under the line and folds it again', async () => {
    const root = draw(createElement(MoreText, { more: LONG }))
    const toggle = root.querySelector<HTMLButtonElement>('button.pref-more-toggle')!
    const text = root.querySelector<HTMLElement>('.pref-more-text')!
    expect([toggle.textContent, toggle.getAttribute('aria-expanded'), text.hidden]).toEqual([t('settings.en-savoir-plus'), 'false', true])
    await click(toggle)
    expect([toggle.getAttribute('aria-expanded'), text.hidden]).toEqual(['true', false])
    await click(toggle)
    expect(text.hidden).toBe(true)
  })
})

describe('the search', () => {
  it('reads the text behind the « i » as the long text of the row, never the words of the button, and keeps the line as its help', () => {
    const root = draw(createElement(Check, { settingKey: 'historyOff', label: 'Garder l’historique', hint: 'Une ligne.', more: LONG, checked: true, onChange: () => undefined }))
    const [unit] = collectUnits(root)
    expect(unit!.fields.label).toBe('Garder l’historique')
    expect(unit!.fields.hint).toBe('Une ligne.')
    expect(unit!.fields.more).toContain('cas à part')
    expect(unit!.fields.more).not.toContain(t('settings.en-savoir-plus'))
  })
})

describe('the look', () => {
  it('is a button of 20 px, and a popover of 300 px', () => {
    expect(settingsCss).toMatch(/\.pref-learn \{[^}]*width: 20px; height: 20px/)
    expect(settingsCss).toMatch(/\.settings-shell \.lu-popover \{ width: 300px; \}/)
  })
})

describe('the line of help and the « i » (SPEC § 22, answer 7)', () => {
  const SHORT = 'Une aide courte, sur une ligne.'
  const TWO = 'Première phrase de l’aide, assez longue pour compter. Deuxième phrase qui complète ce que la première a dit, et qui dépasse la ligne.'

  it('keeps a help of 90 characters or less in the line, with no « i », and drops a paragraph that repeats it', () => {
    expect(SHORT.length).toBeLessThanOrEqual(90)
    expect(helpOf(SHORT, undefined)).toEqual({ hint: SHORT, more: undefined, cut: false })
    expect(helpOf(SHORT, [SHORT])).toEqual({ hint: SHORT, more: undefined, cut: false })
    expect(helpOf('x'.repeat(90), undefined).cut).toBe(false)
  })

  it('leaves the first sentence in the line and the rest behind the « i » past 90 characters, the same text never in both', () => {
    expect(TWO.length).toBeGreaterThan(90)
    const split = helpOf(TWO, undefined)
    expect(split.hint).toBe('Première phrase de l’aide, assez longue pour compter.')
    expect(split.more).toEqual(['Deuxième phrase qui complète ce que la première a dit, et qui dépasse la ligne.'])
    expect(split.cut).toBe(true)
    expect(helpOf(TWO, [TWO]).more).toEqual(split.more)
  })

  it('shows the « i » of a row whose long help was cut, even when what is behind it is short', () => {
    const root = draw(createElement(Check, { label: 'Nom', hint: TWO, checked: true, onChange: () => undefined }))
    expect(root.querySelector('button.pref-learn')).not.toBeNull()
    expect(root.querySelector('.pref-hint')?.textContent).toBe('Première phrase de l’aide, assez longue pour compter.')
    expect(root.querySelector('.pref-hint')?.textContent).not.toBe(root.querySelector('.pref-more-text')?.textContent)
  })

  it('has no « i » for a short help', () => {
    const root = draw(createElement(Check, { label: 'Nom', hint: SHORT, checked: true, onChange: () => undefined }))
    expect(root.querySelector('button.pref-learn')).toBeNull()
  })
})
