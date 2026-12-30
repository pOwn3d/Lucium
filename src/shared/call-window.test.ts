import { describe, expect, it } from 'vitest'
import { CALL_BAND_HEIGHT, CALL_WARNING_HEIGHT, callKey, callLabel, callMenu, callPageBounds, callWindowBounds, checkFloatingSite, cleanMiniWindowSites, floatingSiteOf, leavesToMiniWindow, PAGE_ASK_HEIGHT, PAGE_BAND_HEIGHT, pageWindowBounds, siteToOffer, mayGoToMiniWindow, offersCall, onTopHolds, parseCallCommand, type CallKey, CALL_COMMANDS } from './call-window'
import { t } from './i18n'
import { COMMANDS, keyLayoutOf } from './keybindings'

const call = { capturing: true, privateWindow: false, privateTab: false, locked: false }
const area = { x: 0, y: 25, width: 1440, height: 875 }
const key = (over: Partial<CallKey> = {}): CallKey => ({ type: 'keyDown', key: 'w', meta: true, control: false, shift: false, alt: false, ...over })

describe('the tabs offered as calls', () => {
  it('is a tab given the camera, the microphone or the screen, never private nor locked', () => {
    expect(offersCall(call)).toBe(true)
    for (const over of [{ capturing: false }, { privateWindow: true }, { privateTab: true }, { locked: true }]) expect(offersCall({ ...call, ...over }), JSON.stringify(over)).toBe(false)
  })

  it('is named by its title and its site, a long title cut, whichever is there when the other is empty', () => {
    expect(callLabel('Point  d’équipe', 'meet.google.com')).toBe('Point d’équipe — meet.google.com')
    expect(callLabel('x'.repeat(200), 'zoom.us')).toBe(`${'x'.repeat(59)}… — zoom.us`)
    expect(callLabel('', 'zoom.us')).toBe('zoom.us')
    expect(callLabel('Salle', '')).toBe('Salle')
  })

  it('is offered directly alone, by a list when there are several, not at all without one', () => {
    const a = { tabId: 'a', label: 'A', out: false }
    const b = { tabId: 'b', label: 'B', out: true }
    expect(callMenu([])).toEqual({ kind: 'none' })
    expect(callMenu([a])).toEqual({ kind: 'direct', call: a })
    expect(callMenu([a, b])).toEqual({ kind: 'list', calls: [a, b] })
  })
})

describe('the pages that may go to the mini window, call or not', () => {
  const page = { url: 'https://meet.google.com/abc', privateWindow: false, privateTab: false, locked: false }

  it('are the web pages, never a private one or one a lock hides', () => {
    expect(mayGoToMiniWindow(page)).toBe(true)
    expect(mayGoToMiniWindow({ ...page, url: 'http://intranet.example/' })).toBe(true)
    for (const over of [{ privateWindow: true }, { privateTab: true }, { locked: true }, { url: 'lucium://newtab' }, { url: 'file:///tmp/a.html' }, { url: '' }]) expect(mayGoToMiniWindow({ ...page, ...over }), JSON.stringify(over)).toBe(false)
  })

  it('open it by themselves on a listed site and its subdomains only', () => {
    expect(leavesToMiniWindow('https://meet.google.com/abc', [])).toBe(false)
    expect(leavesToMiniWindow('https://meet.google.com/abc', ['google.com'])).toBe(true)
    expect(leavesToMiniWindow('https://notgoogle.com/', ['google.com'])).toBe(false)
  })

  it('keeps of a list read again only its host names, once each', () => {
    expect(cleanMiniWindowSites(['zoom.us', 'https://Zoom.us/wc/1', 'not a host', 7, null])).toEqual(['zoom.us'])
    expect(cleanMiniWindowSites('zoom.us')).toEqual([])
  })
})

describe('where the call mini window and its page go', () => {
  it('opens at 480 × 360 in the bottom right of the screen, 16 points from the edges', () => {
    expect(callWindowBounds(area, null)).toEqual({ x: 944, y: 524, width: 480, height: 360 })
  })

  it('opens where it was last, brought back inside the screen and never under its minimum size', () => {
    expect(callWindowBounds(area, { x: 100, y: 200, width: 600, height: 400 })).toEqual({ x: 100, y: 200, width: 600, height: 400 })
    expect(callWindowBounds(area, { x: 5000, y: -300, width: 100, height: 100 })).toEqual({ x: 1080, y: 25, width: 360, height: 270 })
  })

  it('places the page under the band, and under the warning while there is one', () => {
    expect(callPageBounds(480, 360, false)).toEqual({ x: 0, y: CALL_BAND_HEIGHT, width: 480, height: 324 })
    expect(callPageBounds(480, 360, true)).toEqual({ x: 0, y: CALL_BAND_HEIGHT + CALL_WARNING_HEIGHT, width: 480, height: 280 })
    expect(callPageBounds(480, 10, true).height).toBe(0)
  })
})

describe('what the band and the keys may ask', () => {
  it('takes the commands of the band and nothing else', () => {
    for (const kind of ['back', 'close', 'dismiss-warning', 'ready']) expect(parseCallCommand({ kind, extra: 1 })).toEqual({ kind })
    for (const raw of [null, 'close', {}, { kind: 'toggle' }, { kind: 3 }]) expect(parseCallCommand(raw), JSON.stringify(raw)).toBeNull()
  })

  it('keeps ⌘W (Ctrl+W elsewhere) and F6, and leaves everything else to the page', () => {
    expect(callKey(key(), 'darwin')).toBe('close')
    expect(callKey(key({ meta: false, control: true }), 'win32')).toBe('close')
    expect(callKey(key({ meta: false, control: true }), 'darwin')).toBeNull()
    expect(callKey(key(), 'linux')).toBeNull()
    expect(callKey(key({ shift: true }), 'darwin')).toBeNull()
    expect(callKey(key({ type: 'keyUp' }), 'darwin')).toBeNull()
    expect(callKey(key({ meta: false, key: 'F6' }), 'darwin')).toBe('switch')
    expect(callKey(key({ meta: false, key: 'Escape' }), 'darwin')).toBeNull()
  })

  it('knows Wayland does not hold a window above the others', () => {
    expect(onTopHolds('linux', 'wayland')).toBe(false)
    expect(onTopHolds('linux', 'x11')).toBe(true)
    expect(onTopHolds('darwin', undefined)).toBe(true)
  })
})

describe('the shortcuts of the menus that would hang up, pressed in the mini window', () => {
  const press = (key: string, extra: Partial<{ meta: boolean; control: boolean; shift: boolean; alt: boolean }> = {}) => ({ type: 'keyDown', key, code: '', meta: true, control: false, shift: false, alt: false, ...extra })

  it('closes the mini window on the shortcut the user gave « Fermer l’onglet », and still on ⌘W', () => {
    expect(callKey(press('e'), 'darwin', { closeTab: 'CmdOrCtrl+E' })).toBe('close')
    expect(callKey(press('w'), 'darwin', { closeTab: 'CmdOrCtrl+E' })).toBe('close')
    expect(callKey(press('e'), 'darwin')).toBeNull()
  })

  it('keeps reload, back and forward from the tab behind, with the shortcuts in force', () => {
    expect(callKey(press('r'), 'darwin')).toBe('swallow')
    expect(callKey(press('R', { shift: true }), 'darwin')).toBe('swallow')
    expect(callKey(press('['), 'darwin')).toBe('swallow')
    expect(callKey(press(']'), 'darwin')).toBe('swallow')
    // The second press of « Précédent » is an arrow, which Electron names by its `code`.
    expect(callKey({ ...press('ArrowLeft', { control: true }), code: 'ArrowLeft' }, 'darwin')).toBe('swallow')
    expect(callKey(press('r', { meta: false, control: true }), 'win32')).toBe('swallow')
    expect(callKey(press('j'), 'darwin', { reload: 'CmdOrCtrl+J' })).toBe('swallow')
    expect(callKey(press('r'), 'darwin', { reload: 'CmdOrCtrl+J' })).toBeNull()
  })

  it('keeps « Fermer les onglets d’Aujourd’hui » and the clearing of the site’s data, which unload the tab too', () => {
    expect(callKey(press('K', { shift: true }), 'darwin')).toBe('swallow')
    expect(callKey(press('X', { shift: true }), 'darwin')).toBe('swallow')
  })

  it('leaves the other keys to the page', () => {
    for (const key of ['c', 'v', 'd', 'e', 'f']) expect(callKey(press(key), 'darwin')).toBeNull()
    expect(callKey(press('r', { meta: false }), 'darwin')).toBeNull()
  })
})

describe('every command of the menus has its class for the mini window', () => {
  const classed = [...CALL_COMMANDS.close, ...CALL_COMMANDS.swallow, ...CALL_COMMANDS.pass]

  // A new command fails here until someone has said what it does to the tab of a call: `swallow` or `close` when it unloads, closes or moves it.
  it('is in exactly one of the three lists, and the lists name no other command', () => {
    expect(COMMANDS.map((command) => command.id).filter((id) => !classed.includes(id))).toEqual([])
    expect(classed.filter((id, at) => classed.indexOf(id) !== at)).toEqual([])
    expect(classed.filter((id) => !COMMANDS.some((command) => command.id === id))).toEqual([])
  })

  it('keeps every command that closes, unloads or moves a tab, whatever shortcut it is given', () => {
    const press = { type: 'keyDown', key: 'y', code: 'KeyY', meta: true, control: true, shift: false, alt: true }
    for (const kept of ['close', 'swallow'] as const) {
      for (const id of CALL_COMMANDS[kept]) expect(callKey(press, 'darwin', { [id]: 'CmdOrCtrl+Ctrl+Alt+Y' }), id).toBe(kept)
    }
    expect(CALL_COMMANDS.close).toContain('closeTab')
    for (const id of ['closeSplitPane', 'resetPinned', 'clearToday', 'reload', 'back', 'readLater', 'asideSpace', 'moveTabNextSpace', 'moveTabPreviousSpace', 'newIdentity']) expect(CALL_COMMANDS.swallow).toContain(id)
  })

  it('keeps « Fermer ce volet scindé » on its default keys, ⌃⇧-', () => {
    expect(callKey({ type: 'keyDown', key: '_', code: 'Minus', meta: false, control: true, shift: true, alt: false }, 'darwin')).toBe('swallow')
  })

  it('never keeps « Verrouiller maintenant » from the menus', () => {
    expect(callKey({ type: 'keyDown', key: 'l', code: 'KeyL', meta: true, control: true, shift: false, alt: false }, 'darwin', { lockNow: 'CmdOrCtrl+Ctrl+L' })).toBeNull()
  })
})

describe('« Fermer ce volet scindé » (⌃⇧-) on the keyboards where « - » is not where a US keyboard has it', () => {
  const press = (code: string, key: string) => ({ type: 'keyDown', key, code, meta: false, control: true, shift: true, alt: false })
  // The key of « - » and what Shift gives on it: French Mac, French PC, German.
  const keyboards = [
    { name: 'French Mac', code: 'Equal', shifted: '_' },
    { name: 'French PC', code: 'Digit6', shifted: '6' },
    { name: 'German', code: 'Slash', shifted: '_' }
  ]

  it('is kept once the layout was read', () => {
    for (const { name, code, shifted } of keyboards) expect(callKey(press(code, shifted), 'darwin', undefined, keyLayoutOf({ [code]: '-' })), name).toBe('swallow')
    // The place a US keyboard gives « - » to is another key there: it is not taken for it.
    expect(callKey(press('Minus', '°'), 'darwin', undefined, keyLayoutOf({ Minus: ')' }))).toBeNull()
  })

  it('is kept too while no layout was read: in doubt the press does not reach the menus', () => {
    for (const { name, code, shifted } of keyboards) expect(callKey(press(code, shifted), 'darwin'), name).toBe('swallow')
  })

  it('keeps nothing more of the other presses while no layout was read', () => {
    expect(callKey({ ...press('ArrowRight', 'ArrowRight') }, 'darwin')).toBeNull()
    expect(callKey(press('KeyV', 'V'), 'darwin')).toBeNull()
    // No command that hangs up is on a punctuation key with ⌘⇧: a capture (⌘⇧2) goes to its menu.
    expect(callKey({ ...press('Digit2', '@'), control: false, meta: true }, 'darwin')).toBeNull()
  })
})

describe('what the list of the floating window accepts', () => {
  it('reduces a domain or a pasted address to its site, without « www. »', () => {
    expect(floatingSiteOf(' WWW.Meet.Google.com ')).toBe('meet.google.com')
    expect(floatingSiteOf('https://zoom.us/j/8812345?pwd=abc')).toBe('zoom.us')
  })

  it('refuses a word without a dot, a space, this machine and the pages of Lucium', () => {
    for (const typed of ['meet', 'meet google', 'meet .com', 'localhost', 'http://localhost:3000/', '127.0.0.1', '127.1', '0.0.0.0', 'printer.local', 'app.localhost', '[::1]', 'lucium://settings', 'lucium:settings', 'about:blank', 'file:///tmp/a.html', 'zoom.us/my room', '']) {
      expect(floatingSiteOf(typed), typed).toBeNull()
    }
  })

  it('says why a site is not added', () => {
    expect(checkFloatingSite('zoom.us', [])).toEqual({ site: 'zoom.us' })
    expect(checkFloatingSite('meet google', [])).toEqual({ error: t('floating-site.invalide') })
    expect(checkFloatingSite('https://zoom.us/j/1', ['zoom.us'])).toEqual({ error: t('floating-site.doublon', { site: 'zoom.us' }) })
    expect(checkFloatingSite('app.zoom.us', ['zoom.us'])).toEqual({ error: t('sleep.ce-site-est-deja-couvert-par-parent', { parent: 'zoom.us' }) })
  })

  it('keeps of a saved list the accepted sites, the newest ones when it is too long', () => {
    expect(cleanMiniWindowSites(['localhost', '127.0.0.1', 'zoom.us'])).toEqual(['zoom.us'])
    const many = Array.from({ length: 205 }, (_, i) => `s${i}.example`)
    expect(cleanMiniWindowSites(many)).toEqual(many.slice(5))
  })

  it('offers a site once, and neither a listed one nor one the list refuses', () => {
    expect(siteToOffer('https://visio.example/room', [], [])).toBe('visio.example')
    expect(siteToOffer('https://visio.example/room', [], ['visio.example'])).toBeNull()
    expect(siteToOffer('https://a.visio.example/', ['visio.example'], [])).toBeNull()
    expect(siteToOffer('http://localhost:8765/', [], [])).toBeNull()
  })
})

describe('where the window of a page goes', () => {
  const window = { x: 100, y: 50, width: 1000, height: 700 }

  it('opens in the bottom corner of the window of the tab that the sidebar leaves', () => {
    expect(pageWindowBounds(area, null, window, false)).toEqual({ x: 664, y: 458, width: 420, height: 276 })
    expect(pageWindowBounds(area, null, window, true)).toEqual({ x: 116, y: 458, width: 420, height: 276 })
  })

  it('opens where it was last, between 320 and 640 wide', () => {
    expect(pageWindowBounds(area, { x: 20, y: 30, width: 900, height: 100 }, window, false)).toEqual({ x: 20, y: 30, width: 640, height: 220 })
  })

  it('leaves the taller band above the page and the question under it', () => {
    expect(callPageBounds(420, 276, false, false, true, true)).toEqual({ x: 0, y: PAGE_BAND_HEIGHT, width: 420, height: 276 - PAGE_BAND_HEIGHT - PAGE_ASK_HEIGHT })
  })

  it('reads the three gestures of its band, and nothing else', () => {
    for (const kind of ['mute', 'always', 'no-thanks']) expect(parseCallCommand({ kind })).toEqual({ kind })
    expect(parseCallCommand({ kind: 'never' })).toBeNull()
  })
})
