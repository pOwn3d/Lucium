// @vitest-environment happy-dom
// « Aperçu avant impression » in a document: what is asked of the main process, what the buttons answer, where the preview is placed.

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PrintPreviewReply, PrintSheetRequest } from '@shared/print-preview'
import { click, mount, type, type Mounted } from './dom.test-support'
import { PRINT_PREVIEW_DELAY_MS, PrintSheet } from './PrintSheet'

const bridge = vi.hoisted(() => ({ printPreview: vi.fn(), printPlace: vi.fn(), printAct: vi.fn() }))
vi.mock('./api', () => ({ api: () => bridge, useSnapshot: () => null }))

const request: PrintSheetRequest = { id: 'print-1', printers: [{ name: 'laser', label: 'Laser-Office' }], backgrounds: true, margins: 'normal', mac: true }

let mounted: Mounted | null = null
beforeEach(() => {
  vi.useFakeTimers()
  bridge.printPreview.mockReset().mockResolvedValue({ ok: true, pages: 3 } satisfies PrintPreviewReply)
  bridge.printPlace.mockReset()
  bridge.printAct.mockReset()
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const settle = () => act(async () => void (await vi.advanceTimersByTimeAsync(PRINT_PREVIEW_DELAY_MS)))

function open(patch: Partial<PrintSheetRequest> = {}) {
  mounted = mount(createElement(PrintSheet, { request: { ...request, ...patch } }))
  const root = mounted.container
  const button = (action: string) => root.querySelector<HTMLButtonElement>(`button[data-action="${action}"]`)!
  const labelled = (text: string) => [...root.querySelectorAll('button')].find((one) => one.textContent === text)!
  return { root, button, labelled }
}

describe('the print sheet', () => {
  it('asks for the preview, then counts the sheets and places the view', async () => {
    const { root, button } = open()
    expect(button('print').getAttribute('aria-disabled')).toBe('true')
    expect(bridge.printPlace).toHaveBeenLastCalledWith('print-1', null)
    await settle()
    expect(bridge.printPreview).toHaveBeenCalledWith('print-1', expect.objectContaining({ destination: 'laser' }))
    expect(root.querySelector('.lu-counter')?.textContent).toBe('3 feuilles')
    expect(bridge.printPlace).toHaveBeenLastCalledWith('print-1', expect.objectContaining({ width: expect.any(Number) }))
  })

  it('answers print, the system box and cancel', async () => {
    const { button } = open()
    await settle()
    await click(button('print'))
    expect(bridge.printAct).toHaveBeenLastCalledWith('print-1', 'print', expect.objectContaining({ destination: 'laser' }))
    await click(button('system'))
    expect(bridge.printAct).toHaveBeenLastCalledWith('print-1', 'system', expect.anything())
    await click(button('cancel'))
    expect(bridge.printAct).toHaveBeenLastCalledWith('print-1', 'cancel', expect.anything())
  })

  it('lets the copies be erased and typed again, and prints nothing while the field is empty', async () => {
    const { root, button } = open()
    await settle()
    const field = root.querySelector<HTMLInputElement>('input[type="number"]')!
    type(field, '')
    expect(field.value).toBe('')
    expect(button('print').getAttribute('aria-disabled')).toBe('true')
    await click(button('print'))
    expect(bridge.printAct).not.toHaveBeenCalled()
    // What a browser does with a key pressed in the empty field: the figure is added to what the field shows.
    type(field, `${field.value}2`)
    await click(button('print'))
    expect(bridge.printAct).toHaveBeenLastCalledWith('print-1', 'print', expect.objectContaining({ copies: 2 }))
  })

  it('brings the copies within the bounds when the field is left', async () => {
    const { root, button } = open()
    await settle()
    const field = root.querySelector<HTMLInputElement>('input[type="number"]')!
    type(field, '150')
    act(() => {
      field.focus()
      field.blur()
    })
    expect(field.value).toBe('99')
    await click(button('print'))
    expect(bridge.printAct).toHaveBeenLastCalledWith('print-1', 'print', expect.objectContaining({ copies: 99 }))
  })

  it('offers to save a PDF, with no copies, color nor sides, when no printer is found', async () => {
    const { root, button } = open({ printers: [] })
    await settle()
    expect(root.textContent).toContain('Aucune imprimante trouvée')
    expect(button('print').textContent).toBe('Enregistrer…')
    expect(root.querySelector('input[type="number"]')).toBeNull()
    expect(root.textContent).not.toContain('Recto verso')
    expect(root.textContent).not.toContain('noir et blanc')
  })

  it('refuses a range it cannot read, and two ranges for a printer of a Mac', async () => {
    const { root, button, labelled } = open()
    await settle()
    await click(labelled('Choisir'))
    const field = root.querySelector<HTMLInputElement>('.print-field input[aria-describedby]')!
    type(field, 'x')
    await settle()
    expect(root.textContent).toContain('Écrivez les pages ainsi')
    expect(button('print').getAttribute('aria-disabled')).toBe('true')
    type(field, '1, 3')
    await settle()
    expect(root.textContent).toContain('une seule suite de pages')
    expect(button('print').getAttribute('aria-disabled')).toBe('true')
    await click(button('print'))
    expect(bridge.printAct).not.toHaveBeenCalled()
    type(field, '1-3')
    await settle()
    expect(button('print').getAttribute('aria-disabled')).toBeNull()
  })

  it('prints in black and white from a box, and says how to write the pages until the range is refused', async () => {
    const { root, button, labelled } = open()
    await settle()
    await click(root.querySelector<HTMLInputElement>('input[type="checkbox"]')!)
    // Black and white lays the pages out again: printing waits for the new preview.
    await settle()
    await click(button('print'))
    expect(bridge.printAct).toHaveBeenLastCalledWith('print-1', 'print', expect.objectContaining({ color: false }))
    await click(labelled('Choisir'))
    const field = root.querySelector<HTMLInputElement>('.print-field input[aria-describedby]')!
    const said = () => root.querySelector(`#${CSS.escape(field.getAttribute('aria-describedby')!)}`)?.textContent
    expect(said()).toBe('Par exemple 1-3, 5')
    type(field, 'x')
    expect(said()).toContain('Écrivez les pages ainsi')
    expect(root.textContent).not.toContain('Par exemple 1-3, 5')
  })

  it('says it has no preview, takes the view away, and tries again on demand', async () => {
    bridge.printPreview.mockResolvedValueOnce({ ok: false } satisfies PrintPreviewReply)
    const { root, button } = open()
    await settle()
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('Aperçu impossible')
    expect(bridge.printPlace).toHaveBeenLastCalledWith('print-1', null)
    await click(button('retry'))
    await settle()
    expect(root.querySelector('[role="alert"]')).toBeNull()
  })

  it('says the same, and logs, when the request is not answered', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    bridge.printPreview.mockRejectedValueOnce(new Error('gone'))
    const { root } = open()
    await settle()
    expect(root.querySelector('[role="alert"]')).not.toBeNull()
    expect(error).toHaveBeenCalledWith('[print] the preview was not answered:', expect.any(Error))
  })
})
