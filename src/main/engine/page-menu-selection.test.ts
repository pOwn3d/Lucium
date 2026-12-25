// The right-click menu of a selection (« Copier le lien vers la sélection », « Traduire la sélection ») and the format « Enregistrer la page sous… »
// writes. A real ElectronPage over fakes (electron-page.test-support.ts), no window.

import { clipboard } from 'electron'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { t } from '@shared/i18n'
import { itemLabelled, makePage } from './electron-page.test-support'

vi.mock('electron', async () => (await import('./electron-page.test-support')).electronStub())
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))

afterEach(() => vi.clearAllMocks())

const options = (translate: boolean) => () => ({ qrCode: false, readAloud: false, translate })

describe('« Copier le lien vers la sélection »', () => {
  it('writes a link that highlights the selection, from the address as it is copied', async () => {
    vi.mocked(clipboard.writeText).mockResolvedValue(undefined)
    const { wc } = await makePage({ events: { menuOptions: options(false), copyLink: (url: string) => url.replace('?utm_source=x', '') } })
    wc.url = 'https://exemple.fr/page?utm_source=x'
    itemLabelled(wc.rightClick({ selectionText: ' deux mots ' }), t('engine.copier-le-lien-vers-la-selection'))!.click!()
    expect(clipboard.writeText).toHaveBeenCalledWith('https://exemple.fr/page#:~:text=deux%20mots')
  })

  it('is not offered without a selection, in a frame of the page, nor on a page that is not on the web', async () => {
    const { wc } = await makePage({ events: { menuOptions: options(false) } })
    const label = t('engine.copier-le-lien-vers-la-selection')
    wc.url = 'https://exemple.fr/'
    expect(itemLabelled(wc.rightClick({ selectionText: '  ' }), label)).toBeUndefined()
    expect(itemLabelled(wc.rightClick({ selectionText: 'mot', frame: {} }), label)).toBeUndefined()
    wc.url = 'file:///tmp/a.html'
    expect(itemLabelled(wc.rightClick({ selectionText: 'mot' }), label)).toBeUndefined()
  })
})

describe('« Traduire la sélection »', () => {
  it('hands the selection and the window point of the click, while the translation is on', async () => {
    const translateSelection = vi.fn()
    const { wc } = await makePage({ events: { menuOptions: options(true), translateSelection } })
    itemLabelled(wc.rightClick({ selectionText: ' the cat ', x: 10, y: 20 }), t('engine.traduire-la-selection'))!.click!()
    expect(translateSelection).toHaveBeenCalledWith('the cat', { x: 210, y: 70 })
  })

  it('is not offered while the translation is off', async () => {
    const { wc } = await makePage({ events: { menuOptions: options(false), translateSelection: vi.fn() } })
    expect(itemLabelled(wc.rightClick({ selectionText: 'the cat' }), t('engine.traduire-la-selection'))).toBeUndefined()
  })
})

describe('« Traduire… » (the small window)', () => {
  it('takes a selection of the page without offering to replace it', async () => {
    const translateInWindow = vi.fn()
    const { wc } = await makePage({ events: { menuOptions: options(true), translateInWindow } })
    itemLabelled(wc.rightClick({ selectionText: ' the cat ' }), t('engine.traduire-dans-une-fenetre'))!.click!()
    expect(translateInWindow).toHaveBeenCalledWith('the cat', false)
  })

  it('takes a selection of a field, to be replaced only in the main frame, never from a password, and not with the translation off', async () => {
    const translateInWindow = vi.fn()
    const { wc } = await makePage({ events: { menuOptions: options(true), translateInWindow } })
    const label = t('engine.traduire-dans-une-fenetre')
    itemLabelled(wc.rightClick({ isEditable: true, selectionText: 'the cat', frame: wc.mainFrame }), label)!.click!()
    itemLabelled(wc.rightClick({ isEditable: true, selectionText: 'the dog', frame: {} }), label)!.click!()
    expect(translateInWindow.mock.calls).toEqual([['the cat', true], ['the dog', false]])
    expect(itemLabelled(wc.rightClick({ isEditable: true, selectionText: 'secret', formControlType: 'input-password', frame: wc.mainFrame }), label)).toBeUndefined()
    expect(itemLabelled(wc.rightClick({ isEditable: true, selectionText: '  ', frame: wc.mainFrame }), label)).toBeUndefined()
    const off = await makePage({ events: { menuOptions: options(false), translateInWindow } })
    expect(itemLabelled(off.wc.rightClick({ selectionText: 'the cat' }), label)).toBeUndefined()
  })
})

describe('« Enregistrer la page sous… »', () => {
  it('asks the engine for MHTML for a .mhtml name, and for the complete page otherwise', async () => {
    const { page, wc } = await makePage()
    const savePage = vi.fn(async () => undefined)
    Object.assign(wc, { savePage })
    await page.savePage('/tmp/a.mhtml')
    await page.savePage('/tmp/a.html')
    expect(savePage.mock.calls).toEqual([
      ['/tmp/a.mhtml', 'MHTML'],
      ['/tmp/a.html', 'HTMLComplete']
    ])
  })
})
