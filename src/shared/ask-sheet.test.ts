import { describe, expect, it } from 'vitest'
import { askSheetAnswer, askSheetOf, askSheetOrder } from './ask-sheet'

const box = { buttons: ['Tout effacer', 'Effacer tous les profils', 'Annuler'], defaultId: 2, cancelId: 2, message: 'Tout effacer ?', detail: 'Un.\n\nDeux.' }
const content = askSheetOf(box, { name: 'clear-all', tone: 'destroy', icon: 'trash', bullets: true })

describe('the question of Lucium, from what the box of the system was asked with', () => {
  it('keeps the title, the buttons and the focus, and makes one line per paragraph', () => {
    expect(content).toEqual({ name: 'clear-all', tone: 'destroy', icon: 'trash', bullets: true, title: 'Tout effacer ?', lines: ['Un.', 'Deux.'], buttons: box.buttons, cancelId: 2, defaultId: 2 })
  })

  it('has a box to tick only when the question offers one', () => {
    expect(askSheetOf({ ...box, checkboxLabel: 'Ne plus demander' }, content).check).toBe('Ne plus demander')
  })

  it('draws the cancel first and the main button last', () => {
    expect(askSheetOrder(content)).toEqual([2, 1, 0])
    expect(askSheetOrder({ buttons: ['Quitter', 'Annuler'], cancelId: 1 })).toEqual([1, 0])
  })
})

describe('the answer the interface sends', () => {
  it('is taken for a button the question has', () => {
    expect(askSheetAnswer(content, 0, false)).toEqual({ response: 0, checked: false })
  })

  it.each([3, -1, 0.5, '0', undefined, Number.NaN])('is refused for %s', (response) => {
    expect(askSheetAnswer(content, response, false)).toBeNull()
  })

  it('carries a tick only where there is a box, and only a true one', () => {
    expect(askSheetAnswer(content, 0, true)).toEqual({ response: 0, checked: false })
    const boxed = { ...content, check: 'Ne plus demander' }
    expect(askSheetAnswer(boxed, 0, true)).toEqual({ response: 0, checked: true })
    expect(askSheetAnswer(boxed, 0, 'yes')).toEqual({ response: 0, checked: false })
  })
})
