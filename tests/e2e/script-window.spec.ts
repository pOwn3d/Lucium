// A shop opens an empty window on the click, asks its server for the address of the product, then writes it into that window
// (`window.open('about:blank', '_blank')`, then `location.href`). The window must be given to the page and be a tab that stays.

import { expect, test } from '@playwright/test'
import { launchLucium, type Running } from './launch'
import { activeTabId, dismissWelcome, openTab, serveSite, tabAt, titledPage, waitForState, type LocalSite } from './helpers'

let site: LocalSite
let running: Running

const SHOP = titledPage(
  'Boutique',
  `<button id="product" style="padding:20px">Un produit</button>
   <button id="held" style="padding:20px">Une fenêtre gardée</button>
   <script>
     document.getElementById('product').onclick = () => {
       const opened = window.open('about:blank', '_blank')
       window.handle = opened === null ? 'none' : 'window'
       if (!opened) return
       opened.opener = null
       // The address comes later, as from a server.
       setTimeout(() => { opened.location.href = '/product' }, 600)
     }
     document.getElementById('held').onclick = () => { window.kept = window.open() }
   </script>`
)

test.beforeAll(async () => {
  site = await serveSite({ '/shop': SHOP, '/product': titledPage('Le produit') })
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

test('a product opened through an empty window arrives in a new tab that stays', async () => {
  const shop = await openTab(running, `${site.origin}/shop`, 'Boutique')
  await shop.page.click('#product')
  const state = await waitForState(running.page, (s) => tabAt(s, `${site.origin}/product`)?.title === 'Le produit', 'the product in a tab')
  expect(await shop.page.evaluate(() => (globalThis as unknown as { handle: string }).handle)).toBe('window')
  expect(await activeTabId(running.page)).toBe(tabAt(state, `${site.origin}/product`)!.id)
})

test('an empty window the page keeps stays open until the page closes it', async () => {
  const shop = await openTab(running, `${site.origin}/shop`, 'Boutique')
  await shop.page.click('#held')
  await waitForState(running.page, (s) => s.state.tabs.some((tab) => tab.url === 'about:blank'), 'the empty tab')
  await expect.poll(() => shop.page.evaluate(() => (globalThis as unknown as { kept: { closed: boolean } }).kept.closed)).toBe(false)
  await shop.page.evaluate(() => (globalThis as unknown as { kept: { close(): void } }).kept.close())
  await waitForState(running.page, (s) => !s.state.tabs.some((tab) => tab.url === 'about:blank'), 'the empty tab closed by its page')
})
