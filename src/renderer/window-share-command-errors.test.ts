// @vitest-environment happy-dom
// The command window of the annotated share, its script run against its own page: what it says and writes when a request to the main process fails.
// Before, nothing was caught: the button did nothing, the status line kept its last sentence (« Partage en cours » after a stop that had failed), and
// nothing reached the log of the main process.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import type { ShareState, WindowShareApi } from '@shared/window-share'
import commandHtml from './window-share-command.html?raw'

const IDLE: ShareState = { sharing: null, missing: false, pass: false, passNote: null, shortcut: 'on', hidden: false, blank: false }
const SHARING: ShareState = { ...IDLE, sharing: { id: 'window:1', name: 'Notes' } }
const gone = (): Promise<never> => Promise.reject(new Error('the main process did not answer'))

let api: { [K in keyof WindowShareApi]: ReturnType<typeof vi.fn<WindowShareApi[K]>> }
let tell: (state: ShareState) => void = () => undefined
let logged: ReturnType<typeof vi.spyOn>
/** The listeners the script puts on the document: removed after each test, or the script of an earlier test would still answer a key (the page has one script). */
const onDocument: Array<[string, EventListenerOrEventListenerObject]> = []

/** The page with its script run, as the window loads it. */
async function page(): Promise<void> {
  document.body.innerHTML = /<main[\s\S]*<\/main>/.exec(commandHtml)![0]
  ;(window as unknown as { luciumShare: unknown }).luciumShare = api
  vi.resetModules()
  await import('./window-share-command')
  await turn()
}

const turn = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))
const status = (): string => document.getElementById('window-share-status')!.textContent ?? ''
const press = async (id: string): Promise<void> => {
  document.getElementById(id)!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  await turn()
}
const FAILED = (): string => t('window-share.demande-echouee')

beforeEach(() => {
  const addListener = document.addEventListener.bind(document)
  vi.spyOn(document, 'addEventListener').mockImplementation((type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions) => {
    onDocument.push([type, listener])
    addListener(type, listener, options)
  })
  setLanguage('fr')
  logged = vi.spyOn(console, 'error').mockImplementation(() => undefined)
  api = {
    list: vi.fn(async () => ({ ok: true as const, windows: [{ id: 'window:1', name: 'Notes' }] })),
    start: vi.fn(async () => ({ ok: true as const })),
    stop: vi.fn(async () => undefined),
    close: vi.fn(async () => undefined),
    onState: vi.fn((listener: (state: ShareState) => void) => {
      tell = listener
      return () => undefined
    }),
    setBrush: vi.fn(async () => undefined),
    edit: vi.fn(async () => undefined),
    setPass: vi.fn(async () => undefined),
    setShortcut: vi.fn(async () => undefined)
  } as never
})

afterEach(() => {
  for (const [type, listener] of onDocument.splice(0)) document.removeEventListener(type, listener)
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

describe('a request of the command window that fails', () => {
  it('is said and logged when the windows cannot be listed', async () => {
    api.list.mockImplementation(gone)
    await page()
    expect(status()).toBe(FAILED())
    expect(logged).toHaveBeenCalledWith('[ui] the command window of the share: the list of the windows failed:', expect.stringContaining('the main process did not answer'))
  })

  it('does not say « Partage arrêté » for a stop that failed', async () => {
    api.stop.mockImplementation(gone)
    await page()
    tell(SHARING)
    await press('window-share-toggle')
    expect(api.stop).toHaveBeenCalledTimes(1)
    expect(status()).toBe(FAILED())
    expect(logged).toHaveBeenCalledWith('[ui] the command window of the share: the stop failed:', expect.any(String))
  })

  it('says « Partage arrêté » once the stop was done', async () => {
    await page()
    tell(SHARING)
    await press('window-share-toggle')
    expect(status()).toBe(t('window-share.arrete'))
  })

  it('starts the window chosen in the drawn list of the windows', async () => {
    api.list.mockImplementation(async () => ({ ok: true as const, windows: [{ id: 'window:1', name: 'Notes' }, { id: 'window:2', name: 'Terminal' }] }))
    await page()
    tell(IDLE)
    const list = document.getElementById('window-share-windows')!
    expect(list.getAttribute('role')).toBe('combobox')
    expect(list.textContent).toBe('Notes')
    list.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    document.querySelector<HTMLElement>('[role="option"][data-value="window:2"]')!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(list.textContent).toBe('Terminal')
    await press('window-share-toggle')
    expect(api.start).toHaveBeenCalledWith('window:2')
  })

  it('is said when the share cannot be started', async () => {
    api.start.mockImplementation(gone)
    await page()
    tell(IDLE)
    await press('window-share-toggle')
    expect(api.start).toHaveBeenCalledWith('window:1')
    expect(status()).toBe(FAILED())
  })

  it('is said for the passage mode, a tool, an edit and the switch of the shortcut', async () => {
    for (const name of ['setPass', 'setBrush', 'edit', 'setShortcut'] as const) api[name].mockImplementation(gone)
    await page()
    const tries: Array<[string, () => Promise<void>]> = [
      ['the passage mode', () => press('window-share-mode-pass')],
      ['the brush', async () => {
        document.querySelector<HTMLButtonElement>('#window-share-tools button')!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
        await turn()
      }],
      ['the edit undo', () => press('window-share-undo')],
      ['the shortcut of the passage', async () => {
        document.getElementById('window-share-shortcut')!.dispatchEvent(new Event('change', { bubbles: true }))
        await turn()
      }]
    ]
    for (const [what, run] of tries) {
      tell(SHARING)
      expect(status(), what).not.toBe(FAILED())
      await run()
      expect(status(), what).toBe(FAILED())
      expect(logged, what).toHaveBeenCalledWith(`[ui] the command window of the share: ${what} failed:`, expect.any(String))
    }
  })
})

describe('the line under the switch of the shortcut', () => {
  const line = (): string => document.getElementById('window-share-shortcut-hint')!.textContent ?? ''

  it('warns that a held shortcut may stay silent when the state says so, and only then', async () => {
    await page()
    tell({ ...SHARING, shortcutUncertain: true })
    expect(line()).toBe(t('window-share.raccourci-wayland'))
    tell(SHARING)
    expect(line()).toBe('')
  })
})

describe('an error of the page that nothing caught', () => {
  it('is written to the console as a `[ui]` line, which the main process relays to its log', async () => {
    await page()
    logged.mockClear()
    const event = new Event('unhandledrejection')
    Object.defineProperty(event, 'reason', { value: new Error('lost') })
    window.dispatchEvent(event)
    expect(logged).toHaveBeenCalledWith('[ui] a promise was rejected and nothing handled it:', expect.stringContaining('lost'))
  })
})

describe('closing the palette (it has no title bar)', () => {
  const key = (init: KeyboardEventInit): KeyboardEvent => {
    const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init })
    document.dispatchEvent(event)
    return event
  }

  it('asks the main process to close when its button is pressed, and the button is named', async () => {
    await page()
    const button = document.getElementById('window-share-close')!
    expect(button.getAttribute('aria-label')).toBe(t('window-share.fermer-palette'))
    expect(button.title).toBe(button.getAttribute('aria-label'))
    await press('window-share-close')
    expect(api.close).toHaveBeenCalledTimes(1)
  })

  it('asks the main process to close on Escape', async () => {
    await page()
    key({ key: 'Escape' })
    await turn()
    expect(api.close).toHaveBeenCalledTimes(1)
  })

  it('leaves Escape to what already used it, and to an input method that composes a text', async () => {
    await page()
    const used = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    used.preventDefault()
    document.dispatchEvent(used)
    key({ key: 'Escape', isComposing: true })
    await turn()
    expect(api.close).not.toHaveBeenCalled()
  })

  it('says and logs a closing that fails', async () => {
    api.close.mockImplementation(gone)
    await page()
    await press('window-share-close')
    expect(status()).toBe(FAILED())
    expect(logged).toHaveBeenCalledWith('[ui] the command window of the share: the close failed:', expect.stringContaining('the main process did not answer'))
  })
})

// The main process tells changes only: none comes between the opening of the palette and the first share.
describe('the command window as it opens, before the main process has told anything', () => {
  const toggle = (): HTMLButtonElement => document.getElementById('window-share-toggle') as HTMLButtonElement

  it('names its main button and its pill, and can start the share of the window listed', async () => {
    await page()
    expect(toggle().textContent).toBe(t('window-share.partager-la-fenetre'))
    expect(document.getElementById('window-share-pill')!.textContent).toBe(t('window-share.pastille-arrete'))
    expect(document.getElementById('window-share-windows')!.textContent).toBe('Notes')
    expect(toggle().disabled).toBe(false)
  })

  it('offers no share while there is no window to choose: the list on its way, or one that could not be read', async () => {
    api.list.mockImplementation(() => new Promise(() => undefined))
    await page()
    expect(toggle().disabled).toBe(true)
    api.list.mockImplementation(gone)
    await page()
    expect(toggle().disabled).toBe(true)
  })
})

describe('the two forms of the command window', () => {
  const hidden = (id: string): boolean => document.getElementById(id)!.hidden === true
  const form = (): string | undefined => document.getElementById('window-share-form')!.dataset['form']

  it('is a sheet before a share: « Annuler » and « Partager la fenêtre », without the tools of the drawing', async () => {
    await page()
    expect(form()).toBe('sheet')
    expect(document.getElementById('window-share-cancel')!.textContent).toBe(t('window-share.annuler-partage'))
    expect(['window-share-cancel', 'window-share-toggle', 'window-share-draw', 'window-share-keys'].map(hidden)).toEqual([false, false, true, true])
  })

  it('is the palette while a window is shared, and the sheet again after it', async () => {
    await page()
    tell(SHARING)
    expect(form()).toBe('palette')
    expect(['window-share-cancel', 'window-share-toggle', 'window-share-draw', 'window-share-keys'].map(hidden)).toEqual([true, false, false, false])
    tell(IDLE)
    expect(form()).toBe('sheet')
    expect(hidden('window-share-cancel')).toBe(false)
  })

  it('closes without a share on « Annuler »', async () => {
    await page()
    await press('window-share-cancel')
    expect(api.close).toHaveBeenCalledTimes(1)
    expect(api.start).not.toHaveBeenCalled()
  })
})

describe('what to pick in the video call', () => {
  const guide = (): HTMLElement => document.getElementById('window-share-guide')!

  it.each(['fr', 'en', 'es'] as const)('stands first in the palette while a window is shared, and names the annotated window, not the one chosen (%s)', async (language) => {
    const at = (search: string): void => (window as unknown as { happyDOM: { setURL(url: string): void } }).happyDOM.setURL(`http://localhost/window-share-command.html${search}`)
    setLanguage(language)
    at(`?lang=${language}`)
    await page()
    at('')
    expect(guide().hidden).toBe(true)
    tell(SHARING)
    expect(guide().hidden).toBe(false)
    expect(guide().textContent).toContain(t('window-share.fenetre-annotee'))
    expect(guide().textContent).not.toContain('Notes')
    expect(guide().previousElementSibling!.tagName).toBe('HEADER')
    tell(IDLE)
    expect(guide().hidden).toBe(true)
  })
})

describe('the passage mode, in the command window as its address says the system', () => {
  const controls = (): Array<boolean | 'until-found'> =>
    [
      document.getElementById('window-share-cap-mode')!,
      document.getElementById('window-share-mode-draw')!.parentElement!,
      document.getElementById('window-share-shortcut')!.parentElement!,
      document.getElementById('window-share-shortcut-hint')!
    ].map((control) => control.hidden)
  const on = async (search: string): Promise<ReturnType<typeof controls>> => {
    ;(window as unknown as { happyDOM: { setURL(url: string): void } }).happyDOM.setURL(`http://localhost/window-share-command.html${search}`)
    await page()
    return controls()
  }

  it.each(['win32', 'linux'])('has none of its controls on %s', async (platform) => {
    expect(await on(`?platform=${platform}`)).toEqual([true, true, true, true])
  })

  it('has them on macOS', async () => {
    expect(await on('?platform=darwin')).toEqual([false, false, false, false])
  })
})

describe('the name of the shared window', () => {
  it('is not said again under the list that already shows it, and comes back when that window is gone', async () => {
    await page()
    const current = () => document.getElementById('window-share-current')!.textContent
    tell(SHARING)
    await turn()
    expect(current()).toBe('')
    tell({ ...SHARING, missing: true })
    await turn()
    expect(current()).toContain('Notes')
  })
})
