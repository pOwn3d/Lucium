// « Fill with my contact details » in the real application, on whichever system runs it: the right click, the entry of the menu, the box that
// asks, then the fields. The menu is drawn by Lucium and clicked as a person would; the system's box cannot be clicked by the test: it is caught
// in the main process, where the test reads what it holds and answers. The page is served on 127.0.0.1; nothing leaves the machine.

import { expect, test } from '@playwright/test'
import { callBridge, dismissWelcome, expectStays, openTab, serveSite, setSettings, titledPage, waitForWindow, type LocalSite } from './helpers'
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

  await running.app.evaluate(({ dialog }) => {
    const caught: Caught = { boxes: [], answer: 0 }
    ;(globalThis as unknown as { caught: Caught }).caught = caught
    dialog.showMessageBox = (async (...args: unknown[]) => {
      caught.boxes.push(args[args.length - 1] as Caught['boxes'][number])
      return { response: caught.answer, checkboxChecked: false }
    }) as typeof dialog.showMessageBox
  })

  /** Right click in the first field, then the entry of the menu, with `answer` for the box (0 fills, 1 cancels: the action comes first). */
  const ask = async (answer: number): Promise<void> => {
    await running.app.evaluate((_electron, response) => {
      const caught = (globalThis as unknown as { caught: Caught }).caught
      caught.answer = response
    }, answer)
    await page.locator('#given').click({ button: 'right' })
    // The menu of the page is drawn by Lucium, in a view of its own over the window (shell/drawn-menu.ts): its entry is clicked there.
    const menu = await waitForWindow(running.app, (url) => url.endsWith('/drawn-menu.html'))
    await menu.getByRole('menuitem', { name: ENTRY }).click()
  }
  const boxes = () => running.app.evaluate(() => (globalThis as unknown as { caught: Caught }).caught.boxes)
  const values = () => page.evaluate(() => ['given', 'mail', 'clipped', 'far'].map((id) => (document.getElementById(id) as HTMLInputElement).value))

  await ask(1)
  await expect.poll(async () => (await boxes()).length).toBe(1)
  expect((await boxes())[0]).toMatchObject({ defaultId: 1, cancelId: 1, noLink: true })
  expect((await boxes())[0]!.detail).not.toContain('camille')
  await expectStays(values, ['', '', '', ''], 'a cancelled box writes nothing', 1000)

  await ask(0)
  await expect.poll(values, { timeout: 10_000 }).toEqual(['Camille', 'camille@example.org', '', ''])
})
