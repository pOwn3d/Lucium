// The panel of the site (the padlock of the toolbar), drawn by the application: the row of a Tweak has its switch, then « Modifier »,
// « Exporter » and « Supprimer » side by side. Those buttons were laid at the same spot of the row, on top of one another, and drew one glyph
// nobody could read: their boxes are measured here where the application draws them, each one is used, and a picture of the row is kept with
// the results of the run (test-results/), over a light page and over a dark one, for a person to look at.
// The panel has no row of extensions any more (the designer's answers of section 22): src/renderer/site-panel-extensions.test.ts holds that it draws none.

import { expect, test, type Locator, type Page } from '@playwright/test'
import { launchLucium, type Running } from './launch'
import { dismissWelcome, dispatch, openTab, requestPanel, serveSite, setSettings, snapshotOf, waitForPanel, waitForState, expectStays, type LocalSite } from './helpers'

let site: LocalSite
let running: Running | undefined

/** A page of one colour, which it declares (`theme-color`): the card of the panel takes its fill from the colour of the page behind it. */
const coloredPage = (title: string, ground: string, ink: string) =>
  `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="theme-color" content="${ground}"><title>${title}</title></head><body style="margin:0;background:${ground};color:${ink}"><h1>${title}</h1></body></html>`

test.beforeAll(async () => {
  site = await serveSite({ '/light': coloredPage('Page claire', '#ffffff', '#16181f'), '/dark': coloredPage('Page sombre', '#212225', '#f1f2f6') })
})

test.afterAll(async () => {
  await site.close()
})

test.afterEach(async () => {
  await running?.close()
  running = undefined
})

const TWEAK = 'Zoom'
/** The buttons of the row by their name, in French or in English (the interface follows the language of the system). */
const NAMES = {
  edit: new RegExp(`^(Modifier|Edit) ${TWEAK}$`),
  export: new RegExp(`^(Exporter|Export) ${TWEAK}$`),
  delete: new RegExp(`^(Supprimer|Delete) ${TWEAK}$`)
} as const
type Action = keyof typeof NAMES

type Box = { x: number; y: number; width: number; height: number }
const boxOf = async (locator: Locator): Promise<Box> => {
  const box = await locator.boundingBox()
  expect(box, `the box of ${locator.toString()}`).not.toBeNull()
  return box!
}
const tweaks = async (page: Page) => ((await snapshotOf(page)).state as unknown as { boosts: Array<{ name: string; enabled: boolean }> }).boosts

/** Starts the application on a page of the local site that has one Tweak, opens the panel of the site and unfolds its Tweaks. */
async function panelWithTweak(colorScheme: 'light' | 'dark', boostSharing: boolean): Promise<{ overlay: Page; row: Locator }> {
  running = await launchLucium({ colorScheme })
  await dismissWelcome(running.app, running.page)
  await setSettings(running.page, { boostsEnabled: true, boostSharing })
  await dispatch(running.page, { type: 'boost/save', boost: { host: '127.0.0.1', name: TWEAK, enabled: true, css: 'body { zoom: 1.1 }' } })
  await waitForState(running.page, (s) => ((s.state as unknown as { boosts?: unknown[] }).boosts ?? []).length === 1, 'the Tweak saved')
  if (colorScheme === 'light') await openTab(running, `${site.origin}/light`, 'Page claire')
  else await openTab(running, `${site.origin}/dark`, 'Page sombre')
  await requestPanel(running.page, { panel: 'site' })
  const overlay = await waitForPanel(running.app, '.scc')
  const section = overlay.locator('.scc-section').filter({ has: overlay.locator('.scc-section-title', { hasText: /^(Retouches|Tweaks)$/ }) })
  const head = section.locator('.scc-section-head')
  if ((await head.getAttribute('aria-expanded')) !== 'true') await head.click()
  const row = section.locator('.scc-boost-row')
  await expect(row).toHaveCount(1)
  await row.scrollIntoViewIfNeeded()
  // The card grows out of the button and its content fades in: the boxes are measured once it has settled.
  await overlay.locator('.scc').evaluate((card) => Promise.allSettled(card.getAnimations({ subtree: true }).map((animation) => animation.finished)))
  return { overlay, row }
}

/** The buttons of the row are all there, in this order, each of a size a pointer hits, inside the row, after the switch, none over another. */
async function expectSideBySide(row: Locator, actions: readonly Action[]): Promise<void> {
  const shown = row.locator('.scc-boost-actions button')
  await expect(shown).toHaveCount(actions.length)
  const rowBox = await boxOf(row)
  const switchBox = await boxOf(row.getByRole('switch'))
  const boxes: Box[] = []
  for (const [index, action] of actions.entries()) {
    const button = row.getByRole('button', { name: NAMES[action], exact: true })
    await expect(button, action).toBeVisible()
    // In the order of the row: the n-th button is the one named so.
    await expect(shown.nth(index), action).toHaveAccessibleName(NAMES[action])
    await expect(button, action).toHaveAttribute('title', NAMES[action])
    const box = await boxOf(button)
    expect(box.width, `${action}: width`).toBeGreaterThanOrEqual(26)
    expect(box.height, `${action}: height`).toBeGreaterThanOrEqual(28)
    expect(box.x, `${action}: inside the row`).toBeGreaterThanOrEqual(rowBox.x - 0.5)
    expect(box.x + box.width, `${action}: inside the row`).toBeLessThanOrEqual(rowBox.x + rowBox.width + 0.5)
    expect(box.y, `${action}: inside the row`).toBeGreaterThanOrEqual(rowBox.y - 0.5)
    expect(box.y + box.height, `${action}: inside the row`).toBeLessThanOrEqual(rowBox.y + rowBox.height + 0.5)
    boxes.push(box)
  }
  // Each button ends before the next one starts; the switch (and the name in it) ends where the first button starts.
  for (let i = 1; i < boxes.length; i++) {
    expect(boxes[i - 1]!.x + boxes[i - 1]!.width, `${actions[i - 1]} and ${actions[i]} side by side, not one over the other`).toBeLessThanOrEqual(boxes[i]!.x + 0.5)
  }
  expect(switchBox.x + switchBox.width, 'the switch leaves the buttons their room').toBeLessThanOrEqual(boxes[0]!.x + 0.5)
}

test('site panel: the row of a Tweak has « Modifier », « Exporter » and « Supprimer » side by side, each doing its work', async () => {
  const { overlay, row } = await panelWithTweak('light', true)
  await expectSideBySide(row, ['edit', 'export', 'delete'])
  await row.screenshot({ path: test.info().outputPath('boost-row-light.png') })

  // The order of the keyboard: the switch, then the three buttons.
  await row.getByRole('switch').focus()
  for (const action of ['edit', 'export', 'delete'] as const) {
    await overlay.keyboard.press('Tab')
    await expect(row.getByRole('button', { name: NAMES[action], exact: true }), action).toBeFocused()
  }

  // The bin under the pointer, and the picture of it.
  await row.getByRole('button', { name: NAMES.delete, exact: true }).hover()
  await row.screenshot({ path: test.info().outputPath('boost-row-light-delete-hover.png') })

  // « Supprimer » asks first; « Annuler » keeps the Tweak and puts the row back.
  await row.getByRole('button', { name: NAMES.delete, exact: true }).click()
  const question = overlay.locator('.scc-boost-confirm')
  await expect(question).toBeVisible()
  await question.getByRole('button', { name: /^(Annuler|Cancel)$/ }).click()
  await expect(overlay.locator('.scc-boost-row:not(.scc-boost-confirm)')).toHaveCount(1)
  expect((await tweaks(running!.page)).map((one) => one.name)).toEqual([TWEAK])

  // A double-click on the name renames the Tweak in place, and does not switch it off and on again.
  await row.locator('.scc-boost-name').dblclick()
  const field = overlay.locator('.scc-rename-field')
  await expect(field).toBeFocused()
  await overlay.locator('.scc-boost-rename').screenshot({ path: test.info().outputPath('boost-row-light-rename.png') })
  await expectStays(async () => (await tweaks(running!.page))[0]?.enabled, true, 'the Tweak stays on after the double-click', 800)
  await field.press('Escape')
  await expect(row.getByRole('switch')).toBeFocused()

  // « Modifier » opens the editor of that Tweak.
  await row.getByRole('button', { name: NAMES.edit, exact: true }).click()
  const editor = await waitForPanel(running!.app, '.bx')
  await expect(editor.locator('.bx-title')).toHaveText(TWEAK)
})

test('site panel: over a dark page the buttons of a Tweak are side by side, and « Exporter » is there only while the sharing of Tweaks is on', async () => {
  const { row } = await panelWithTweak('dark', true)
  await expectSideBySide(row, ['edit', 'export', 'delete'])
  await row.screenshot({ path: test.info().outputPath('boost-row-dark.png') })
  const withThree = (await boxOf(row.getByRole('switch'))).width

  await setSettings(running!.page, { boostSharing: false })
  await expect(row.getByRole('button', { name: NAMES.export, exact: true })).toHaveCount(0)
  await expectSideBySide(row, ['edit', 'delete'])
  await row.screenshot({ path: test.info().outputPath('boost-row-dark-no-sharing.png') })
  // The switch, and the name in it, takes the room the missing button leaves.
  expect((await boxOf(row.getByRole('switch'))).width).toBeGreaterThan(withThree + 20)
})
