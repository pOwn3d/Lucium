// Engine checks for « Découvrir Lucium » (shared/discover.ts, renderer/Discover.tsx): what only a real application shows. The panel opens from Aide ›
// Découvrir Lucium with the focus in its search; its cards are there, every one named by a heading; a typed search narrows them; Tab goes from the search to
// a chip; « Essayer » of the command bar's card leaves the panel for the command bar, and « Régler » of a card for the Settings; Escape empties the search
// then closes the panel; and, in both schemes, the contour of the search field and of a chip is 3 : 1 against the nearest opaque colour behind it (WCAG
// 1.4.11; on the gradient of the header, against the worst of its stops). Real input (sendInputEvent) drives the keyboard and the buttons. The calls the buttons make that write a file or open a tab (a capture of the
// whole page, the save as Markdown, a private tab) are not pressed here: their effect is another suite's (`capture`, `markdown`, `webtools`).
// `LUCIUM_SMOKE_ONLY=discover pnpm test:engine` runs only this file. Written with the panel and never run by its author (AGENTS.md §1: a run opens windows).

import { app, BrowserWindow, Menu, nativeTheme, type MenuItem, type WebContents } from 'electron'
import { discoverEntriesFor } from '@shared/discover'
import { t } from '@shared/i18n'
import type { SmokeContext } from './smoke'
import { noteCheck, waiterOf } from './smoke-kit'

type Check = (name: string, ok: boolean, detail?: string) => void

interface Box {
  x: number
  y: number
  w: number
  h: number
}

const waitFor = waiterOf(6000, 50)

export async function smokeDiscover(ctx: SmokeContext, check: Check): Promise<void> {
  const { browser, overlayView, win } = ctx
  const ui = overlayView.webContents
  const evaluate = <T>(from: WebContents, script: string) => from.executeJavaScript(script) as Promise<T>
  const click = async (box: Box) => {
    const x = Math.round(box.x + box.w / 2)
    const y = Math.round(box.y + box.h / 2)
    // The events reach the page in the order they are sent: what a press does is waited for by the check that follows, never by a delay here.
    ui.sendInputEvent({ type: 'mouseMove', x, y })
    ui.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 })
    ui.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 })
  }
  const key = (keyCode: string) => {
    ui.sendInputEvent({ type: 'keyDown', keyCode })
    ui.sendInputEvent({ type: 'keyUp', keyCode })
  }
  const typeText = (text: string) => {
    for (const ch of text) {
      ui.sendInputEvent({ type: 'keyDown', keyCode: ch })
      ui.sendInputEvent({ type: 'char', keyCode: ch })
      ui.sendInputEvent({ type: 'keyUp', keyCode: ch })
    }
  }
  const fieldValue = () => evaluate<string>(ui, `document.querySelector('input[type="search"]')?.value ?? ''`)
  /** The cards this system shows. */
  const cards = discoverEntriesFor(process.platform)
  const cardCount = () => evaluate<number>(ui, `document.querySelectorAll('article.dv-card').length`)
  /** The button of a card (by its heading) with this text, as a box to click. */
  const buttonOf = (heading: string, label: string) =>
    evaluate<Box | null>(
      ui,
      `(() => { const card = [...document.querySelectorAll('article.dv-card')].find((c) => c.querySelector('h4')?.textContent === ${JSON.stringify(heading)}); const b = card && [...card.querySelectorAll('button')].find((x) => x.textContent === ${JSON.stringify(label)}); if (!b) return null; b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return r.width > 0 ? { x: r.x, y: r.y, w: r.width, h: r.height } : null })()`
    )
  const previousTheme = nativeTheme.themeSource

  try {
    // ---- 1. the entry of the Aide menu opens the panel, the focus in the search ----
    const help = Menu.getApplicationMenu()?.items.find((item) => item.role === 'help')
    const entry: MenuItem | undefined = help?.submenu?.items.find((item) => item.label === t('discover.titre'))
    check('menu: Aide has « Découvrir Lucium »', entry !== undefined, help?.submenu?.items.map((item) => item.label).join(' | '))
    check('menu: it comes right after « Premiers pas »', help?.submenu?.items.findIndex((item) => item.label === t('discover.titre')) === 1)
    // A focus ring is only drawn in the application the keyboard goes to: it is brought forward before the panel is asked for (the panel then takes the focus itself).
    app.focus({ steal: true })
    win.focus()
    entry?.click()
    check('menu: it opens the panel', await waitFor(() => browser.currentPanel() === 'discover'), JSON.stringify(browser.currentOverlay()))
    // « Open » is the main process's word: the panel is drawn a moment later, so the field is waited for before anything reads it.
    check('open: the focus is in the search field', await waitFor(async () => (await evaluate<string | undefined>(ui, `document.activeElement?.getAttribute('type')`)) === 'search', 3000))
    // Waited for, like everything the page draws; the detail says what the page holds, so that a ring that never comes can be told from a late one.
    const focusFacts = () => evaluate<string>(ui, `(() => { const e = document.activeElement; const s = getComputedStyle(e); return 'hasFocus=' + document.hasFocus() + ' focus-visible=' + e.matches(':focus-visible') + ' outline=' + s.outlineStyle + ' ' + s.outlineWidth + ' shadow=' + s.boxShadow })()`)
    const searchRing = await waitFor(() => evaluate<boolean>(ui, `(() => { const s = getComputedStyle(document.querySelector('input[type="search"]')); return s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0 })()`))
    check('open: the search field has a visible ring when it has the focus (an outline, not only the halo of the template)', searchRing, await focusFacts())

    // ---- 2. the cards ----
    check('cards: every function of Lucium has its card', (await waitFor(async () => (await cardCount()) === cards.length)) && (await cardCount()) === cards.length, String(await cardCount()))
    check(
      'cards: each one is named by its heading, and each of its buttons says which card it is for',
      await evaluate<boolean>(ui, `[...document.querySelectorAll('article.dv-card')].every((c) => c.getAttribute('aria-labelledby') === c.querySelector('h4')?.id && [...c.querySelectorAll('button')].every((b) => b.getAttribute('aria-describedby') === c.querySelector('h4')?.id && (b.getAttribute('aria-label') ?? '').endsWith(', ' + c.querySelector('h4')?.textContent)))`)
    )
    check('cards: every shortcut shown is a group named once, its capsules hidden from the screen reader', await evaluate<boolean>(ui, `[...document.querySelectorAll('.dv-keys')].every((g) => g.getAttribute('role') === 'group' && g.getAttribute('aria-label') && [...g.querySelectorAll('kbd')].every((k) => k.getAttribute('aria-hidden') === 'true'))`))
    check('cards: nothing is wider than the panel (no sideways scroll)', await evaluate<boolean>(ui, `(() => { const b = document.querySelector('.dv-body'); return b ? b.scrollWidth <= b.clientWidth + 1 : false })()`))

    // ---- 3. a typed search narrows them ----
    typeText('capture')
    const narrows = await waitFor(async () => (await fieldValue()) === 'capture' && (await cardCount()) < cards.length)
    const narrowed = await cardCount()
    check('search: « capture » narrows the cards, and the status says how many are left', narrows && narrowed > 0 && (await evaluate<string>(ui, `document.querySelector('[role="status"]')?.textContent ?? ''`)).length > 0, String(narrowed))

    // ---- 4. the keyboard: Escape empties the search, Tab leaves it for the first chip ----
    key('Escape')
    check('Escape: the first press empties the search and keeps the panel', (await waitFor(async () => (await fieldValue()) === '' && (await cardCount()) === cards.length)) && browser.currentPanel() === 'discover')
    key('Tab')
    check('Tab: the focus goes from the search to a chip', await waitFor(() => evaluate<boolean>(ui, `document.activeElement?.classList.contains('tk-chip') === true`)), await evaluate<string>(ui, `document.activeElement?.outerHTML.slice(0, 120) ?? ''`))
    const chipRing = await waitFor(() => evaluate<boolean>(ui, `(() => { const s = getComputedStyle(document.activeElement); return (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none' })()`))
    check('Tab: the chip that has the focus has a visible ring (outline or shadow)', chipRing, await focusFacts())

    // ---- 5. « Essayer » of the command bar's card leaves the panel for the bar ----
    const barCard = t('discover.barre-nom')
    const tryBar = await buttonOf(barCard, t('discover.essayer'))
    check('Essayer: the card of the command bar has its button', tryBar !== null)
    if (tryBar) await click(tryBar)
    check('Essayer: the panel gives way to the command bar', await waitFor(() => browser.currentPanel() === 'commandbar'), JSON.stringify(browser.currentOverlay()))
    browser.closeOverlay()
    await waitFor(() => browser.currentPanel() === null)

    // ---- 6. « Régler » of a card opens the Settings ----
    entry?.click()
    await waitFor(() => browser.currentPanel() === 'discover')
    await waitFor(async () => (await cardCount()) === cards.length)
    const adjust = await buttonOf(t('discover.protection-nom'), t('discover.regler'))
    if (adjust) await click(adjust)
    // The Settings are a window of their own, not a panel of the layer (browser-overlay.ts `settingsOpener`).
    const settingsWindows = () => BrowserWindow.getAllWindows().filter((w) => w.getTitle() === t('settings.reglages'))
    check('Régler: the card of the protection opens the Settings window and leaves the panel', adjust !== null && (await waitFor(() => settingsWindows().length === 1 && browser.currentPanel() === null)), BrowserWindow.getAllWindows().map((w) => w.getTitle()).join(' | '))
    for (const window of settingsWindows()) window.close()
    await waitFor(() => settingsWindows().length === 0)
    browser.closeOverlay()
    await waitFor(() => browser.currentPanel() === null)

    // ---- 7. Escape closes the panel when the search is empty ----
    entry?.click()
    await waitFor(() => browser.currentPanel() === 'discover')
    await waitFor(async () => (await evaluate<string | undefined>(ui, `document.activeElement?.getAttribute('type')`)) === 'search', 3000)
    key('Escape')
    check('Escape: with the search empty, it closes the panel', await waitFor(() => browser.currentPanel() === null), JSON.stringify(browser.currentOverlay()))

    // ---- 8. the contour of the search field and of a chip, 3 : 1, in both schemes ----
    for (const scheme of ['light', 'dark'] as const) {
      nativeTheme.themeSource = scheme
      entry?.click()
      await waitFor(() => browser.currentPanel() === 'discover')
      await waitFor(async () => (await cardCount()) === cards.length)
      // The scheme reaches the page as the media query it answers.
      await waitFor(() => evaluate<boolean>(ui, `matchMedia('(prefers-color-scheme: dark)').matches === ${scheme === 'dark'}`))
      // The header of the panel is a gradient and has no background colour of its own: the contour is measured against each of its stops, the worst kept.
      // A canvas turns any CSS colour (`color(srgb …)`, `oklch(…)`) into the pixel it paints. Nothing painted behind: 0, never a white taken for granted.
      const ratios = await evaluate<Record<'field' | 'chip', { ratio: number; colours: string }>>(
        ui,
        `(() => {
          const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
          const rgba = (c) => { pen.clearRect(0, 0, 1, 1); pen.fillStyle = c; pen.fillRect(0, 0, 1, 1); return [...pen.getImageData(0, 0, 1, 1).data] }
          const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4) }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b) }
          const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
          const behind = (el) => {
            for (let n = el.parentElement; n; n = n.parentElement) {
              const style = getComputedStyle(n)
              const stops = style.backgroundImage.includes('gradient') ? style.backgroundImage.match(/(?:rgba?|hsla?|oklch|oklab|color)\\([^()]*\\)/g) : null
              if (stops) return stops
              if (rgba(style.backgroundColor)[3] > 242) return [style.backgroundColor]
            }
            return []
          }
          const contour = (sel) => {
            const el = document.querySelector(sel)
            const line = getComputedStyle(el).borderTopColor
            const grounds = behind(el)
            return { ratio: grounds.length ? Math.min(...grounds.map((g) => ratio(rgba(line), rgba(g)))) : 0, colours: line + ' on ' + grounds.join(' / ') }
          }
          return { field: contour('.dv .tk-field'), chip: contour('.dv .tk-chip[aria-pressed="false"]') }
        })()`
      )
      check(`${scheme}: the contour of the search field is 3 : 1 at least`, ratios.field.ratio >= 3, `${ratios.field.ratio.toFixed(2)} (${ratios.field.colours})`)
      check(`${scheme}: the contour of a chip is 3 : 1 at least`, ratios.chip.ratio >= 3, `${ratios.chip.ratio.toFixed(2)} (${ratios.chip.colours})`)
      browser.closeOverlay()
      await waitFor(() => browser.currentPanel() === null)
    }

    // ---- 9. the marks and the notebook, once switched on ----
    browser.dispatch({ type: 'settings/update', patch: { discoverMarks: true } })
    entry?.click()
    await waitFor(() => browser.currentPanel() === 'discover')
    const viewChip = () =>
      evaluate<Box | null>(ui, `(() => { const b = [...document.querySelectorAll('.tk-chip')].find((x) => x.textContent === ${JSON.stringify(t('discover.vue-carnet'))}); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })()`)
    await waitFor(async () => (await viewChip()) !== null)
    check('marks: every card has its box « Je connais », 24 px at least', await evaluate<boolean>(ui, `[...document.querySelectorAll('article.dv-card')].every((c) => (c.querySelector('.dv-known input')?.getBoundingClientRect().width ?? 0) >= 24)`))
    const toNotebook = await viewChip()
    if (toNotebook) await click(toNotebook)
    check('notebook: six families and the five cards of the first one', await waitFor(() => evaluate<boolean>(ui, `document.querySelectorAll('.dvn-family').length === 6 && document.querySelectorAll('.dvn-card').length === 5`)))
    check('notebook: nothing is wider than the panel', await evaluate<boolean>(ui, `(() => { const b = document.querySelector('.dv-body'); return b ? b.scrollWidth <= b.clientWidth + 1 : false })()`))
    browser.closeOverlay()
    await waitFor(() => browser.currentPanel() === null)
  } finally {
    nativeTheme.themeSource = previousTheme
    browser.dispatch({ type: 'settings/update', patch: { discoverMarks: false, discoverSeen: [] } })
    browser.closeOverlay()
  }
}

/** `LUCIUM_SMOKE_ONLY=discover`: only these checks, with their own report. */
export async function runDiscoverSmoke(ctx: SmokeContext): Promise<number> {
  const checks: Array<{ name: string; ok: boolean; detail?: string }> = []
  try {
    await smokeDiscover(ctx, (name, ok, detail) => noteCheck(checks, name, ok, detail))
  } catch (error) {
    noteCheck(checks, 'smokeDiscover ran to the end', false, String((error as Error)?.stack ?? error))
  }
  const failed = checks.filter((c) => !c.ok)
  console.log(`LUCIUM_SMOKE_DISCOVER ${JSON.stringify({ checks, failed: failed.length }, null, 2)}`)
  return failed.length === 0 ? 0 : 1
}
