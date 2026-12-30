// The boxes of the system put the action first and « Annuler » second everywhere (audit of 27 December 2026, UX-36), and « Annuler » stays the default.

import { beforeEach, describe, expect, it, vi } from 'vitest'

const show = vi.hoisted(() => vi.fn())
vi.mock('electron', () => ({ dialog: { showMessageBox: show } }))

import { askContactFill } from './contact-fill-box'
import { askInsecureForm } from './insecure-form-box'

const win = {} as never
const boxes = [
  ['contact details', () => askContactFill(win, 'example.org', 'nom')],
  ['password over http', () => askInsecureForm(win, 'example.org')]
] as const

describe.each(boxes)('the box before %s', (_name, ask) => {
  beforeEach(() => show.mockReset())

  it('lists the action then « Annuler », the default and the way out', async () => {
    show.mockResolvedValue({ response: 0 })
    expect(await ask()).toBe(true)
    const options = show.mock.calls[0]![1] as { buttons: string[]; defaultId: number; cancelId: number }
    expect(options.buttons[1]).toBe('Annuler')
    expect([options.defaultId, options.cancelId]).toEqual([1, 1])
    show.mockResolvedValue({ response: 1 })
    expect(await ask()).toBe(false)
  })
})
