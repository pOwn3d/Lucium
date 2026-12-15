import { describe, expect, it } from 'vitest'
import { confirmButtons } from './confirm-box'

describe('confirmButtons', () => {
  it('makes Cancel the default button of a box that destroys something, and the way out of Escape', () => {
    const box = confirmButtons('Effacer', 'Annuler', true)
    expect(box.buttons).toEqual(['Effacer', 'Annuler'])
    expect(box.defaultId).toBe(1)
    expect(box.cancelId).toBe(1)
    expect(box.buttons[box.defaultId]).toBe('Annuler')
  })

  it('keeps the confirmation as the default of a question that costs nothing', () => {
    const box = confirmButtons('Exporter', 'Annuler', false)
    expect(box.defaultId).toBe(0)
    expect(box.cancelId).toBe(1)
  })
})
