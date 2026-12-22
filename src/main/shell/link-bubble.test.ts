// The bubble of a hovered link as the window draws it (link-bubble.ts), over a fake of Electron's views: its page is made once and kept, the text and the
// width go in by one script, the view is put at the foot of the page and taken off when the pointer leaves the link, an answer for a link already left
// puts nothing on screen, and a failure is said in the log. What it says and where it goes: shared/link-bubble.test.ts.

import { afterEach, describe, expect, it, vi } from 'vitest'

interface FakeContents {
  loaded: string[]
  scripts: string[]
  closed: boolean
  measure: () => Promise<unknown>
}

const made = vi.hoisted(() => [] as Array<{ webContents: FakeContents; bounds: unknown }>)
vi.mock('electron', () => {
  class FakeView {
    bounds: unknown = null
    readonly webContents: FakeContents & Record<string, unknown>
    constructor() {
      const contents: FakeContents & Record<string, unknown> = {
        loaded: [],
        scripts: [],
        closed: false,
        measure: async () => 230,
        setWindowOpenHandler: () => undefined,
        on: () => undefined,
        loadURL: async (url: string) => void contents.loaded.push(url),
        executeJavaScript: async (script: string) => (contents.scripts.push(script), contents.measure()),
        isDestroyed: () => contents.closed,
        close: () => void (contents.closed = true)
      }
      this.webContents = contents
      made.push(this)
    }
    setBackgroundColor = (): void => undefined
    setBounds = (bounds: unknown): void => void (this.bounds = bounds)
  }
  return { WebContentsView: FakeView }
})

const { LinkBubble, linkBubblePage, linkBubbleScript } = await import('./link-bubble')
const { LINK_BUBBLE, linkBubbleBounds } = await import('@shared/link-bubble')

const PAGE = { x: 300, y: 80, width: 1000, height: 700 }

function fakeWindow() {
  const children: unknown[] = []
  return {
    children,
    win: {
      isDestroyed: () => false,
      once: () => undefined,
      contentView: {
        children,
        addChildView: (view: unknown) => {
          const at = children.indexOf(view)
          if (at >= 0) children.splice(at, 1)
          children.push(view)
        },
        removeChildView: (view: unknown) => {
          const at = children.indexOf(view)
          if (at >= 0) children.splice(at, 1)
        }
      }
    }
  }
}

afterEach(() => {
  made.length = 0
  vi.restoreAllMocks()
})

describe('the page of the bubble', () => {
  it('runs no script of its own, loads nothing, and is drawn with the surface and the shadow of the interface, on one line', () => {
    const html = linkBubblePage()
    expect(html).toContain(`content="default-src 'none'; style-src 'unsafe-inline'"`)
    expect(html).not.toMatch(/<script/i)
    for (const token of ['--surface:', '--texte:', '--ligne:', '--ombre:', '--police:', '--t-texte:']) expect(html, token).toContain(token)
    expect(html).toMatch(/background: var\(--surface\); box-shadow: var\(--ombre\); color: var\(--texte\)/)
    expect(html).toMatch(/height: 40px;[^}]*border-radius: 10px;[^}]*white-space: nowrap; overflow: hidden; text-overflow: ellipsis;/)
  })

  it('is given the address as a string of the script, whatever it holds', () => {
    const script = linkBubbleScript(`https://exemple.fr/'); alert(1); ('`, 500.7)
    expect(script).toContain(`b.textContent = "https://exemple.fr/'); alert(1); ('";`)
    expect(script).toContain(`b.style.maxWidth = '500px'`)
  })
})

describe('the bubble in its window', () => {
  it('is put at the foot of the page with the width its page measured, and its page is made once for every link', async () => {
    const { win, children } = fakeWindow()
    const bubble = new LinkBubble(win as never)
    await bubble.show('https://exemple.fr/a', PAGE, { x: 0, y: 0 })
    expect(made).toHaveLength(1)
    expect(children).toEqual([made[0]])
    expect(made[0]!.bounds).toEqual(linkBubbleBounds(PAGE, 230, { x: 0, y: 0 }))
    expect(made[0]!.webContents.scripts).toEqual([linkBubbleScript('https://exemple.fr/a', PAGE.width * LINK_BUBBLE.share)])
    await bubble.show('https://exemple.fr/b', PAGE)
    expect(made).toHaveLength(1)
    expect(made[0]!.webContents.loaded).toHaveLength(1)
  })

  it('goes when the pointer leaves the link, its page kept for the next one', async () => {
    const { win, children } = fakeWindow()
    const bubble = new LinkBubble(win as never)
    await bubble.show('https://exemple.fr/a', PAGE)
    bubble.hide()
    expect(children).toEqual([])
    expect(bubble.current()).toBeNull()
    expect(made[0]!.webContents.closed).toBe(false)
  })

  it('puts nothing on screen for a link the pointer already left', async () => {
    const { win, children } = fakeWindow()
    const bubble = new LinkBubble(win as never)
    const shown = bubble.show('https://exemple.fr/a', PAGE)
    bubble.hide()
    await shown
    expect(children).toEqual([])
  })

  it('puts nothing on screen when the pointer leaves the link while the bubble measures itself', async () => {
    const { win, children } = fakeWindow()
    const bubble = new LinkBubble(win as never)
    await bubble.show('https://exemple.fr/a', PAGE)
    bubble.hide()
    let answer: (width: number) => void = () => undefined
    made[0]!.webContents.measure = () => new Promise((resolve) => (answer = resolve))
    const shown = bubble.show('https://exemple.fr/b', PAGE)
    await Promise.resolve()
    await Promise.resolve()
    bubble.hide()
    answer(230)
    await shown
    expect(children).toEqual([])
  })

  it('says in the log why it could not be drawn, and makes its page again at the next link', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const { win, children } = fakeWindow()
    const bubble = new LinkBubble(win as never)
    const first = bubble.show('https://exemple.fr/a', PAGE)
    made[0]!.webContents.measure = async () => 'no width'
    await first
    expect(warn).toHaveBeenCalledWith('[link bubble] the address of a hovered link could not be shown: its page measured "no width"')
    expect(children).toEqual([])
    expect(made[0]!.webContents.closed).toBe(true)
    await bubble.show('https://exemple.fr/b', PAGE)
    expect(made).toHaveLength(2)
    expect(children).toEqual([made[1]])
  })
})

describe('the appearance of the space, on the bubble', () => {
  it('is put on the page before it is measured, and taken off for a space that follows the application', async () => {
    const bubble = new LinkBubble(fakeWindow().win as never)
    await bubble.show('https://exemple.fr/a', PAGE, undefined, 'dark')
    expect(made.at(-1)!.webContents.scripts.at(-1)).toContain('style.colorScheme = "dark";')
    await bubble.show('https://exemple.fr/a', PAGE)
    expect(made.at(-1)!.webContents.scripts.at(-1)).toContain('style.colorScheme = "";')
  })
})
