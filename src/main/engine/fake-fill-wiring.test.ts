// "Remplir avec de fausses données": the rules are tested in shared/fake-fill.test.ts. Here the page of the engine runs over a fake web contents
// (electron-page.test-support.ts), and the shell's step (`Browser.fillFakeForm`) on a stand-in: the class reaches Electron only when a method runs.

import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeFillScript, type FormFieldHint } from '@shared/fake-fill'
import { defaultSettings } from '@shared/model'
import { PasswordVault } from '../password-vault'
import { PasswordService, setPasswordService, type PasswordWindow } from '../shell/password-service'
import { t } from '@shared/i18n'
import { itemLabelled, makePage } from './electron-page.test-support'

// The system's box: 1 is « Remplir », 0 is « Annuler ».
const box = vi.hoisted(() => ({ showMessageBox: vi.fn(async (_win: unknown, _options: Record<string, unknown>) => ({ response: 1 })) }))
vi.mock('electron', async () => ({ ...(await import('./electron-page.test-support')).electronStub(), dialog: box }))
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))

const { Browser } = await import('../shell/browser')
const shellMethods = Browser.prototype as unknown as Record<string, (this: unknown, ...args: unknown[]) => unknown>

const FIELD: FormFieldHint = { index: 0, tag: 'input', type: 'email', name: 'email', id: 'email', autocomplete: 'email', placeholder: '', label: 'E-mail', usable: true }

describe('the wiring of the fake-data fill', () => {
  it('is not offered on a site that is not in Developer Mode', async () => {
    const { wc } = await makePage({ events: { fakeFill: vi.fn(), developerSite: () => false } })
    expect(itemLabelled(wc.rightClick({ isEditable: true }), t('fake-fill.menu'))).toBeUndefined()
  })

  it('offers the entry only on an editable field of the main frame of a normal page', async () => {
    const fakeFill = vi.fn()
    const { wc } = await makePage({ events: { fakeFill, developerSite: () => true } })
    const entry = itemLabelled(wc.rightClick({ isEditable: true, x: 30, y: 40 }), t('fake-fill.menu'))
    expect(entry).toBeDefined()
    entry!.click!()
    expect(fakeFill).toHaveBeenCalledWith(30, 40)

    // Not on a field of a frame (the coordinates would be the frame's), not on what is not a field, not on a page that is not on the web.
    expect(itemLabelled(wc.rightClick({ isEditable: true, frame: { name: 'frame' } }), t('fake-fill.menu'))).toBeUndefined()
    expect(itemLabelled(wc.rightClick({ isEditable: false }), t('fake-fill.menu'))).toBeUndefined()
    wc.url = 'file:///Users/moi/formulaire.html'
    expect(itemLabelled(wc.rightClick({ isEditable: true }), t('fake-fill.menu'))).toBeUndefined()
  })

  it('is not offered when the shell does not fill (the switch is off)', async () => {
    const { wc } = await makePage()
    expect(itemLabelled(wc.rightClick({ isEditable: true }), t('fake-fill.menu'))).toBeUndefined()
  })

  it('plans the fill with the address of the tab, so that an internal page gets an empty plan', async () => {
    const fill = async (url: string): Promise<unknown> => {
      const fillFormFields = vi.fn(async (_values: unknown) => 1)
      const readFormFields = vi.fn(async (_x: number, _y: number) => [FIELD])
      const shell = { pages: new Map([['t', { readFormFields, fillFormFields }]]), store: { get: () => ({ tabs: [{ id: 't', url }] }) } }
      await shellMethods['fillFakeForm']!.call(shell, 't', 5, 6)
      expect(readFormFields).toHaveBeenCalledWith(5, 6)
      return fillFormFields.mock.calls[0]![0]
    }
    expect(await fill('https://boutique.example/inscription')).toEqual([{ index: 0, value: expect.stringContaining('@') }])
    // Still called with an empty plan: the fill step removes the marks the read step left.
    expect(await fill('lucium://settings')).toEqual([])
  })

  it('writes the values with the script of shared/fake-fill, which never submits', async () => {
    const { page, wc } = await makePage()
    wc.executeJavaScript.mockResolvedValueOnce(1)
    const values = [{ index: 0, value: 'jeanne@example.org' }]
    expect(await page.fillFormFields(values)).toBe(1)
    expect(wc.executeJavaScript).toHaveBeenCalledWith(fakeFillScript(values))
  })
})

describe('the wiring of « Remplir avec mes coordonnées »', () => {
  const ME = { givenName: 'Jeanne', familyName: 'Exemple', street: '', postalCode: '', city: '', country: '', phone: '', email: 'jeanne-zyx@example.org' }
  const PHRASE = 'une phrase maître assez longue'
  let dir: string | null = null
  afterEach(() => {
    box.showMessageBox.mockReset()
    box.showMessageBox.mockImplementation(async () => ({ response: 1 }))
    setPasswordService(null)
    if (dir) rmSync(dir, { recursive: true, force: true })
    dir = null
  })

  /** The real service over a real vault that holds `ME`, and the shell's step on a stand-in whose tab shows `url`. */
  async function shellWith(options: { on?: boolean; url?: string; privateTab?: boolean; untrusted?: boolean; touchIdOnFill?: boolean; fingerprint?: () => void } = {}) {
    dir = mkdtempSync(join(tmpdir(), 'lucium-contact-'))
    const vault = new PasswordVault({ path: join(dir, 'passwords.vault'), params: { N: 2 ** 14, r: 8, p: 1 } })
    await vault.create(PHRASE)
    await vault.setContact(ME)
    const settings = { ...defaultSettings(), passwordManager: true, passwordContactFill: options.on !== false, passwordTouchIdOnFill: options.touchIdOnFill === true }
    const asked = options.fingerprint
    const keychain = asked ? ({ available: () => true, enabled: () => true, installed: () => true, load: async () => (asked(), Buffer.alloc(64)) } as never) : undefined
    const service = new PasswordService({ settings: () => settings, vault, power: { on: () => undefined, off: () => undefined }, files: {} as never, keychain })
    setPasswordService(service)
    const toasts: string[] = []
    const window: PasswordWindow = { isPrivate: () => false, target: () => null, toast: (message) => void toasts.push(message), openPanel: () => undefined }
    const readContactFields = vi.fn(async () => [FIELD])
    const fillContactFields = vi.fn(async (values: Array<{ index: number }>, _origin: string) => values.map((value) => value.index))
    const tab = { id: 't', url: options.url ?? 'https://boutique.example/inscription', private: options.privateTab === true }
    const certificate = { untrustedCertificate: options.untrusted === true }
    const shell = { pages: new Map([['t', { readContactFields, fillContactFields }]]), store: { get: () => ({ tabs: [tab] }) }, runtime: { tabs: { t: certificate } }, isTabLocked: () => false, passwordWindow: () => window, win: 'the window' }
    const clicked = tab.url
    const run = () => shellMethods['fillContactForm']!.call(shell, 't', clicked) as Promise<void>
    return { vault, service, settings, window, toasts, tab, certificate, readContactFields, fillContactFields, run }
  }
  const nothing = (s: Awaited<ReturnType<typeof shellWith>>): void => {
    expect(s.readContactFields).not.toHaveBeenCalled()
    expect(s.fillContactFields).not.toHaveBeenCalled()
  }

  it('offers the entry only while the page says it may, on a field of the main frame of an https page', async () => {
    const contactFill = vi.fn()
    let may = true
    const { wc } = await makePage({ events: { contactFill, canFillContact: () => may } })
    const entry = itemLabelled(wc.rightClick({ isEditable: true, x: 30, y: 40 }), t('contact.menu'))
    entry!.click!()
    expect(contactFill).toHaveBeenCalledWith(wc.url)
    expect(itemLabelled(wc.rightClick({ isEditable: true, frame: { name: 'frame' } }), t('contact.menu'))).toBeUndefined()
    may = false
    expect(itemLabelled(wc.rightClick({ isEditable: true }), t('contact.menu'))).toBeUndefined()
    may = true
    wc.url = 'http://boutique.example/inscription'
    expect(itemLabelled(wc.rightClick({ isEditable: true }), t('contact.menu'))).toBeUndefined()
  })

  it('is offered only with the setting on, the vault open and no private tab', async () => {
    expect(defaultSettings().passwordContactFill).toBe(false)
    const s = await shellWith()
    expect(s.service.contactOffered(s.window, false)).toBe(true)
    expect(s.service.contactOffered(s.window, true)).toBe(false)
    s.settings.passwordContactFill = false
    expect(s.service.contactOffered(s.window, false)).toBe(false)
    s.settings.passwordContactFill = true
    s.vault.lock()
    expect(s.service.contactOffered(s.window, false)).toBe(false)
  })

  it('writes the details into the page it read, under its origin, and says which ones without a value', async () => {
    const s = await shellWith()
    await s.run()
    expect(s.readContactFields).toHaveBeenCalled()
    expect(s.fillContactFields).toHaveBeenCalledWith([{ index: 0, value: ME.email }], 'https://boutique.example')
    expect(s.toasts).toEqual([t('contact.remplies', { fields: t('contact.courriel') })])
  })

  it('reads and writes nothing with the setting off', async () => {
    const s = await shellWith({ on: false })
    await s.run()
    nothing(s)
    expect(s.toasts).toEqual([t('contact.reglage-eteint')])
  })

  it('reads and writes nothing with the vault locked', async () => {
    const s = await shellWith()
    s.vault.lock()
    await s.run()
    nothing(s)
  })

  it('writes nothing when the vault locks, or the setting goes off, while the page is being read', async () => {
    for (const change of ['lock', 'off'] as const) {
      const s = await shellWith()
      s.readContactFields.mockImplementationOnce(async () => {
        if (change === 'lock') s.vault.lock()
        else s.settings.passwordContactFill = false
        return [FIELD]
      })
      await s.run()
      expect(s.fillContactFields, change).not.toHaveBeenCalled()
      rmSync(dir!, { recursive: true, force: true })
    }
  })

  it('reads and writes nothing in a private tab, over an invalid certificate, on an http page or an internal one', async () => {
    for (const options of [{ privateTab: true }, { untrusted: true }, { url: 'http://boutique.example/' }, { url: 'lucium://settings' }]) {
      const s = await shellWith(options)
      await s.run()
      nothing(s)
      rmSync(dir!, { recursive: true, force: true })
    }
  })

  it('says that a page could not be filled, and logs the kind of the failure with no value', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const s = await shellWith()
    s.fillContactFields.mockRejectedValueOnce(new Error(`gone while writing ${ME.email}`))
    await s.run()
    expect(s.toasts).toEqual([t('pwd.la-page-n-a-pas-pu-etre-remplie-elle-a-peut')])
    expect(logged).toHaveBeenCalledWith('[passwords] the contact details could not be written into the page:', 'Error')
    expect(JSON.stringify(logged.mock.calls)).not.toContain('jeanne-zyx')
    logged.mockRestore()
  })

  it('asks the same fingerprint as a password fill: with that setting on and no Touch ID, nothing is read', async () => {
    const s = await shellWith({ touchIdOnFill: true })
    await s.run()
    nothing(s)
    expect(s.toasts).toEqual([t('pwd-touch.remplissage-sans-touch-id')])
  })

  it('asks before anything is written, in a box that names the details and the site, never a value, and that cancels by default', async () => {
    const s = await shellWith()
    box.showMessageBox.mockImplementationOnce(async () => {
      expect(s.fillContactFields).not.toHaveBeenCalled()
      return { response: 1 }
    })
    await s.run()
    expect(box.showMessageBox).toHaveBeenCalledWith('the window', expect.objectContaining({ message: t('contact.confirmer-titre', { host: 'boutique.example' }), detail: t('contact.confirmer-texte', { fields: t('contact.courriel') }), buttons: [t('confirm-box.annuler'), t('contact.confirmer-remplir')], defaultId: 0, cancelId: 0, noLink: true }))
    expect(JSON.stringify(box.showMessageBox.mock.calls)).not.toContain('jeanne-zyx')
    expect(s.fillContactFields).toHaveBeenCalledTimes(1)
  })

  it('writes nothing when the person cancels, or when the box cannot be shown', async () => {
    const s = await shellWith()
    box.showMessageBox.mockImplementationOnce(async () => ({ response: 0 }))
    await s.run()
    expect(s.fillContactFields).not.toHaveBeenCalled()
    expect(s.toasts).toEqual([])
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    box.showMessageBox.mockRejectedValueOnce(new Error('no window'))
    await s.run()
    expect(s.fillContactFields).not.toHaveBeenCalled()
    expect(s.toasts).toEqual([t('pwd.la-page-n-a-pas-pu-etre-remplie-elle-a-peut')])
    expect(logged).toHaveBeenCalled()
    logged.mockRestore()
  })

  it('asks everything again once the box is answered: setting, vault, record and site', async () => {
    const SAID = { lock: 'pwd.le-coffre-est-verrouille', off: 'contact.reglage-eteint', erase: 'contact.modifiees', edit: 'contact.modifiees', move: 'contact.page-changee' } as const
    for (const change of Object.keys(SAID) as Array<keyof typeof SAID>) {
      const s = await shellWith()
      box.showMessageBox.mockImplementationOnce(async () => {
        if (change === 'lock') s.vault.lock()
        else if (change === 'off') s.settings.passwordContactFill = false
        else if (change === 'erase') await s.vault.clearContact()
        else if (change === 'edit') await s.vault.setContact({ ...ME, email: 'autre@example.org' })
        else s.tab.url = 'https://elsewhere.example/'
        return { response: 1 }
      })
      await s.run()
      expect(s.fillContactFields, change).not.toHaveBeenCalled()
      expect(s.toasts, change).toEqual([t(SAID[change])])
      setPasswordService(null)
    }
  })

  it('writes nothing when the certificate of the page stops being trusted while the box is open', async () => {
    const s = await shellWith()
    box.showMessageBox.mockImplementationOnce(async () => {
      s.certificate.untrustedCertificate = true
      return { response: 1 }
    })
    await s.run()
    expect(s.fillContactFields).not.toHaveBeenCalled()
  })

  it('asks nothing when there is nothing it could write', async () => {
    const s = await shellWith()
    s.readContactFields.mockResolvedValueOnce([{ ...FIELD, usable: false }])
    await s.run()
    expect(box.showMessageBox).not.toHaveBeenCalled()
    expect(s.toasts).toEqual([t('contact.aucun-champ')])
  })

  it('names only the details the page really took', async () => {
    const s = await shellWith()
    s.fillContactFields.mockResolvedValueOnce([])
    await s.run()
    expect(s.toasts).toEqual([t('contact.aucun-champ')])
  })

  it('writes nothing when the page changed site while the menu was open', async () => {
    const s = await shellWith()
    s.tab.url = 'https://elsewhere.example/'
    await s.run()
    nothing(s)
    expect(s.toasts).toEqual([t('contact.page-changee')])
  })

  it('writes nothing when the page changed site while the fingerprint was awaited', async () => {
    let move = (): void => undefined
    const s = await shellWith({ touchIdOnFill: true, fingerprint: () => move() })
    move = () => void (s.tab.url = 'https://elsewhere.example/')
    await s.run()
    nothing(s)
    expect(s.toasts).toEqual([t('contact.page-changee')])
  })

  it('reads and writes real details from the isolated world, and writes nothing once the page left the origin', async () => {
    const { page, wc } = await makePage()
    const frame = wc.mainFrame as unknown as { url: string }
    frame.url = 'https://boutique.example/inscription'
    wc.executeJavaScriptInIsolatedWorld.mockResolvedValueOnce([FIELD])
    expect(await page.readContactFields!()).toEqual([FIELD])
    wc.executeJavaScriptInIsolatedWorld.mockResolvedValueOnce([0, 7, 'x'])
    // Only indexes of the plan come back, whatever the world answered.
    expect(await page.fillContactFields!([{ index: 0, value: ME.email }], 'https://boutique.example')).toEqual([0])
    expect(wc.executeJavaScript).not.toHaveBeenCalled()
    wc.executeJavaScriptInIsolatedWorld.mockClear()
    frame.url = 'https://elsewhere.example/'
    expect(await page.fillContactFields!([{ index: 0, value: ME.email }], 'https://boutique.example')).toEqual([])
    expect(wc.executeJavaScriptInIsolatedWorld).not.toHaveBeenCalled()
  })
})
