// « Fill with my contact details » in the real application, on whichever system runs it: the right click, the entry of the menu, the box that
// asks, then the fields. The system's menu and box cannot be clicked by the test: both are caught in the main process, where the test reads
// what they hold and answers. The page is served on 127.0.0.1; nothing leaves the machine.

import { expect, test } from '@playwright/test'
import { callBridge, dismissWelcome, expectStays, openTab, serveSite, setSettings, titledPage, type LocalSite } from './helpers'
import { launchLucium, type Running } from './launch'

const DETAILS = { givenName: 'Camille', familyName: 'Exemple', street: '', postalCode: '00000', city: '', country: '', phone: '', email: 'camille@example.org' }
const ENTRY = /^(Fill with my contact details|Remplir avec mes coordonnées|Rellenar con mis datos de contacto)$/
const FORM = titledPage('Inscription', `<form>
  <input id="given" autocomplete="given-name">
  <input id="mail" type="email" autocomplete="email">
  <div style="width:0;height:0;overflow:hidden"><input id="clipped" autocomplete="family-name"></div>
  <div style="height:3000px"></div>
  <input id="far" autocomplete="postal-code">
</form>`)

interface Caught {
  menu?: { items: Array<{ label: string; click: () => void }> }
  boxes: Array<{ detail?: string; defaultId?: number; cancelId?: number; noLink?: boolean }>
  answer: number
}

let site: LocalSite
let running: Running

test.beforeAll(async () => {
  site = await serveSite({ '/form': FORM })
})

test.afterAll(async () => {
  await site.close()
})

test.beforeEach(async () => {
  running = await launchLucium()
  await dismissWelcome(running.app, running.page)
})

test.afterEach(async () => {
  await running.close()
})

test('contact details are written only after the box is accepted, and only into fields in view', async () => {
  await setSettings(running.page, { passwordManager: true, passwordContactFill: true })
  expect(await callBridge(running.page, 'passwords', { kind: 'create', phrase: 'une phrase maître assez longue' })).toMatchObject({ ok: true })
  expect(await callBridge(running.page, 'passwords', { kind: 'contact-set', details: DETAILS })).toMatchObject({ ok: true })
  const { page } = await openTab(running, `${site.origin}/form`, 'Inscription')

  await running.app.evaluate(({ Menu, dialog }) => {
    const caught: Caught = { boxes: [], answer: 0 }
    ;(globalThis as unknown as { caught: Caught }).caught = caught
    const build = Menu.buildFromTemplate.bind(Menu)
    Menu.buildFromTemplate = (template) => {
      const menu = build(template)
      menu.popup = () => void (caught.menu = menu as unknown as Caught['menu'])
      return menu
    }
    dialog.showMessageBox = (async (...args: unknown[]) => {
      caught.boxes.push(args[args.length - 1] as Caught['boxes'][number])
      return { response: caught.answer, checkboxChecked: false }
    }) as typeof dialog.showMessageBox
  })

  /** Right click in the first field, then the entry of the menu, with `answer` for the box (0 cancels, 1 fills). */
  const ask = async (answer: number): Promise<void> => {
    await running.app.evaluate((_electron, response) => {
      const caught = (globalThis as unknown as { caught: Caught }).caught
      caught.answer = response
      delete caught.menu
    }, answer)
    await page.locator('#given').click({ button: 'right' })
    await expect.poll(() => running.app.evaluate((_electron, entry) => (globalThis as unknown as { caught: Caught }).caught.menu?.items.some((item) => new RegExp(entry).test(item.label)) ?? false, ENTRY.source)).toBe(true)
    await running.app.evaluate((_electron, entry) => (globalThis as unknown as { caught: Caught }).caught.menu!.items.find((item) => new RegExp(entry).test(item.label))!.click(), ENTRY.source)
  }
  const boxes = () => running.app.evaluate(() => (globalThis as unknown as { caught: Caught }).caught.boxes)
  const values = () => page.evaluate(() => ['given', 'mail', 'clipped', 'far'].map((id) => (document.getElementById(id) as HTMLInputElement).value))

  await ask(0)
  await expect.poll(async () => (await boxes()).length).toBe(1)
  expect((await boxes())[0]).toMatchObject({ defaultId: 0, cancelId: 0, noLink: true })
  expect((await boxes())[0]!.detail).not.toContain('camille')
  await expectStays(values, ['', '', '', ''], 'a cancelled box writes nothing', 1000)

  await ask(1)
  await expect.poll(values, { timeout: 10_000 }).toEqual(['Camille', 'camille@example.org', '', ''])
})
