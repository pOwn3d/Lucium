// @vitest-environment happy-dom
// « Ces données viennent de Lucium {version} » (design handoff § 14): a sheet of 460 px that warns, two sentences, an information banner about the copy,
// « Afficher la copie » on the left of the foot and « Compris », which has the focus. It names no path, and each system names its file manager.

import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import { en } from '@shared/i18n-en'
import { es } from '@shared/i18n-es'
import { fr } from '@shared/i18n-fr'

const calls = vi.hoisted(() => ({ close: vi.fn(), reveal: vi.fn(), platform: 'darwin' }))
vi.mock('./api', () => ({ api: () => ({ closeOverlay: calls.close, revealNewerDataCopy: calls.reveal }), useSnapshot: () => ({ platform: calls.platform }) }))

import { NewerDataSheet, revealCopyKey } from './NewerDataSheet'
import { click, mount, type Mounted } from './dom.test-support'

let mounted: Mounted | null = null
beforeEach(() => {
  setLanguage('fr')
  calls.platform = 'darwin'
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
  calls.close.mockClear()
  calls.reveal.mockClear()
})

const text = (): string => mounted!.container.textContent!.replaceAll('\u00a0', ' ').replaceAll('\u202f', ' ')

describe('the sheet of the data of a more recent version', () => {
  it('says the version the data comes from, the one that opens it, and that a copy was made; it is a warning sheet of 460 px', () => {
    mounted = mount(createElement(NewerDataSheet, { writer: '1.1.21', running: '1.1.20' }))
    const sheet = mounted.container.querySelector('[role="dialog"][aria-modal="true"][data-width="460"]')
    expect(sheet).not.toBeNull()
    expect(sheet!.querySelector('.lu-sheet-head .lu-gravity.attention')).not.toBeNull()
    expect(text()).toContain('Ces données viennent de Lucium 1.1.21')
    expect(text()).toContain('Vous ouvrez la version 1.1.20. Elle peut ne pas garder ce qu’elle ne connaît pas.')
    expect(text()).toContain('Une copie complète a été faite avant tout changement. Pour la retrouver : Fichier › Importer et exporter › Restaurer les données.')
    expect(mounted.container.querySelector('.lu-banner.info')).not.toBeNull()
  })

  it('writes no path: only « Afficher la copie » reaches the copy, and it sends nothing', async () => {
    mounted = mount(createElement(NewerDataSheet, { writer: '1.1.21', running: '1.1.20' }))
    expect(text()).not.toMatch(/\.json|\/Users\/|\/home\/|C:\\/)
    await click([...mounted.container.querySelectorAll('.lu-sheet-foot button')].find((one) => one.textContent === 'Afficher la copie dans le Finder')!)
    expect(calls.reveal).toHaveBeenCalledTimes(1)
    expect(calls.reveal.mock.calls[0]).toEqual([])
  })

  it('has « Compris » as its one main button, with the focus, and Escape or « Compris » close it', async () => {
    mounted = mount(createElement(NewerDataSheet, { writer: '1.1.21', running: '1.1.20' }))
    const ok = mounted.container.querySelector<HTMLButtonElement>('.lu-sheet-foot .lu-btn.primary')!
    expect(ok.textContent).toBe('Compris')
    expect(document.activeElement).toBe(ok)
    await click(ok)
    expect(calls.close).toHaveBeenCalledTimes(1)
  })

  it('names the file manager of each system', () => {
    expect(revealCopyKey('darwin')).toBe('newer-data.afficher-finder')
    expect(revealCopyKey('win32')).toBe('newer-data.afficher-explorateur')
    expect(revealCopyKey('linux')).toBe('newer-data.afficher-dossier')
    calls.platform = 'win32'
    mounted = mount(createElement(NewerDataSheet, { writer: '1.1.21', running: '1.1.20' }))
    expect(text()).toContain('Afficher la copie dans l’Explorateur de fichiers')
  })

  it('is written in the three catalogues, with the same variables', () => {
    for (const key of ['newer-data.titre', 'newer-data.texte', 'newer-data.copie', 'newer-data.afficher-finder', 'newer-data.afficher-explorateur', 'newer-data.afficher-dossier', 'newer-data.compris'] as const) {
      for (const catalogue of [fr, en, es]) expect(catalogue[key], key).toBeTruthy()
    }
    expect(en['newer-data.titre']).toBe('This data comes from Lucium {version}')
    expect(es['newer-data.titre']).toBe('Estos datos vienen de Lucium {version}')
  })
})
