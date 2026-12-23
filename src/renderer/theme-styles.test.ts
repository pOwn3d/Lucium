// @vitest-environment happy-dom
// « Mes styles » of the theme panel: what it says when empty or refused, and what each button asks of the main process.

import { act, createElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { t } from '@shared/i18n'
import { defaultTheme } from '@shared/theme'
import type { ThemeStyle } from '@shared/theme-styles'
import { button, click, installBridge, mount, settle, type, type Mounted } from './dom.test-support'
import { ThemeStyles } from './ThemeStyles'

const theme = defaultTheme()
let mounted: Mounted | null = null
afterEach(() => {
  mounted?.unmount()
  mounted = null
  vi.restoreAllMocks()
})

function panel(styles: ThemeStyle[] = [], own: object = {}) {
  const sent: unknown[] = []
  const chosen: unknown[] = []
  installBridge({ dispatch: async (action: unknown) => void sent.push(action), themeCode: async (request: unknown) => (sent.push(request), { ok: true, message: 'fait' }), ...own })
  mounted = mount(createElement(ThemeStyles, { styles, theme, choose: (next) => void chosen.push(next), preview: () => undefined, endPreview: () => undefined }))
  return { root: mounted.container, sent, chosen }
}
const field = (root: Element) => root.querySelector<HTMLInputElement>('input')!
const submit = async (root: Element) => click(button(root, t('theme-styles.enregistrer')))
const said = (root: Element) => root.querySelector('[role="status"]')?.textContent
const soir: ThemeStyle = { id: 's1', name: 'Soir', theme: { ...theme, baseColors: ['#336699'], harmony: 'custom' } }

describe('« Mes styles »', () => {
  it('says what to do when there is none, and saves the theme shown under the typed name', async () => {
    const { root, sent } = panel()
    expect(root.textContent).toContain(t('theme-styles.aucun-style'))
    await click(button(root, t('theme-styles.enregistrer-ce-theme')))
    expect(field(root).value).toBe(t('theme-styles.style-n', { n: 1 }))
    type(field(root), 'Matin')
    await submit(root)
    expect(sent).toEqual([{ type: 'style/add', name: 'Matin', theme }])
    expect(root.querySelector('input')).toBeNull()
  })

  it('refuses an empty name with a sentence, keeps the field and sends nothing', async () => {
    const { root, sent } = panel()
    await click(button(root, t('theme-styles.enregistrer-ce-theme')))
    type(field(root), '   ')
    await submit(root)
    expect(said(root)).toBe(t('theme-styles.le-nom-doit-faire', { max: 40 }))
    expect(field(root).getAttribute('aria-invalid')).toBe('true')
    // The reason is read with the field.
    expect(root.querySelector(`[id="${field(root).getAttribute('aria-describedby')}"]`)?.textContent).toBe(said(root))
    expect(sent).toEqual([])
  })

  it('applies, renames and exports a style, and imports one', async () => {
    const { root, sent, chosen } = panel([soir])
    await click(root.querySelector('.tp-theme')!)
    expect(chosen).toEqual([soir.theme])
    await click(root.querySelector(`[aria-label="${t('theme-styles.renommer-name', { name: 'Soir' })}"]`)!)
    type(field(root), 'Nuit')
    await submit(root)
    await click(root.querySelector(`[aria-label="${t('theme-styles.exporter-name', { name: 'Soir' })}"]`)!)
    await click(button(root, t('theme-styles.importer')))
    await settle()
    expect(sent).toEqual([{ type: 'style/rename', id: 's1', name: 'Nuit' }, { kind: 'export-style', styleId: 's1' }, { kind: 'import-style' }])
    expect(said(root)).toBe('fait')
  })

  it('closes the field on Escape without letting the panel hear it, and gives the focus back', async () => {
    const { root } = panel([soir])
    await click(root.querySelector(`[data-opens="s1"]`)!)
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    act(() => void field(root).dispatchEvent(escape))
    expect(escape.defaultPrevented).toBe(true)
    expect(root.querySelector('input')).toBeNull()
    expect(document.activeElement?.getAttribute('data-opens')).toBe('s1')
  })

  it('offers neither saving nor importing when the list is full', () => {
    const { root } = panel(Array.from({ length: 20 }, (_, n) => ({ ...soir, id: `s${n}` })))
    expect(button(root, t('theme-styles.enregistrer-ce-theme')).hasAttribute('disabled')).toBe(true)
    expect(button(root, t('theme-styles.importer')).hasAttribute('disabled')).toBe(true)
    expect(root.textContent).toContain(t('theme-styles.la-liste-est-pleine', { max: 20 }))
  })

  it('says that the action did not go through when the main process fails, and logs the cause', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const failure = new Error('down')
    const { root } = panel([soir], { themeCode: () => Promise.reject(failure), dispatch: () => Promise.reject(failure) })
    await click(button(root, t('theme-styles.importer')))
    await settle()
    expect(said(root)).toBe(t('theme-editor.l-action-n-a-pas-abouti'))
    await click(root.querySelector(`[data-opens="s1"]`)!)
    await submit(root)
    await settle()
    expect(said(root)).toBe(t('theme-editor.l-action-n-a-pas-abouti'))
    expect(warn).toHaveBeenCalledWith('[styles] saving a style failed:', failure)
  })
})
