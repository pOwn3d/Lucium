import { runInNewContext } from 'node:vm'
import { describe, expect, it } from 'vitest'
import { readContactScript, writeContactScript } from '@shared/contact-page'

// (In src/main because it runs the page code in a node `vm`, as login-form.test.ts does.) A stand-in for the DOM with just the members the
// page code uses: each case below changes one thing of a field that is otherwise seen, so each names the guard that must refuse it.

const ORIGIN = 'https://shop.example'
const WHITE = 'rgba(255, 255, 255, 1)'
const CLEAR = 'rgba(0, 0, 0, 0)'
const BLACK = 'rgba(0, 0, 0, 1)'

type Style = Record<string, string>
const FIELD_STYLE: Style = {
  fontSize: '13px', color: BLACK, backgroundColor: WHITE, backgroundImage: 'none', textIndent: '0px', letterSpacing: 'normal', lineHeight: 'normal',
  paddingLeft: '2px', paddingRight: '2px', paddingTop: '1px', paddingBottom: '1px', maskImage: 'none', clipPath: 'none', clip: 'auto',
  webkitTextSecurity: 'none', fontSizeAdjust: 'none',
  borderTopWidth: '1px', borderTopStyle: 'solid', borderTopColor: 'rgba(118, 118, 118, 1)'
}
const box = (left = 20, top = 20, width = 200, height = 30) => ({ left, top, width, height, right: left + width, bottom: top + height })

class FakeElement {
  style: Style = { backgroundColor: CLEAR, backgroundImage: 'none' }
  parentElement: FakeElement | null = null
  rect = box(0, 0, 800, 600)
  tagName = 'BODY'
  assignedSlot = null
  getAttribute(this: FakeInput, name: string): string | null {
    return this.attrs[name] ?? null
  }
  querySelectorAll(this: { inputs: FakeInput[] }): FakeInput[] {
    return this.inputs
  }
  getBoundingClientRect() {
    return this.rect
  }
}
class FakeInput extends FakeElement {
  override tagName = 'INPUT'
  override style: Style = { ...FIELD_STYLE }
  override rect = box()
  attrs: Record<string, string> = { autocomplete: 'email' }
  type = 'text'
  isConnected = true
  disabled = false
  readOnly = false
  form = null
  labels = []
  events: string[] = []
  /** What the engine's observer and our own look are told about this field. */
  engine: { isVisible?: boolean; intersectionRatio: number } | 'silent' = { isVisible: true, intersectionRatio: 1 }
  shown = true
  hit: FakeElement | null = this
  under: FakeElement[] = []
  onInput = (): void => undefined
  #value = ''
  get value(): string {
    return this.#value
  }
  set value(next: string) {
    this.#value = next
  }
  checkVisibility(): boolean {
    return this.shown
  }
  getRootNode(): unknown {
    return this.root
  }
  root: unknown
  dispatchEvent(event: { type: string }): void {
    this.events.push(event.type)
    if (event.type === 'input') this.onInput()
  }
}

function pageWith(...inputs: FakeInput[]) {
  const body = Object.assign(new FakeElement(), { inputs })
  const at = (x: number, y: number) => inputs.find((el) => x >= el.rect.left && x <= el.rect.right && y >= el.rect.top && y <= el.rect.bottom)
  const doc = {
    body,
    activeElement: inputs[0] as unknown,
    elementFromPoint: (x: number, y: number) => at(x, y)?.hit ?? null,
    elementsFromPoint: (x: number, y: number) => [at(x, y)!, ...at(x, y)!.under, body],
    createElement: () => {
      let fill = '#000000'
      return {
        getContext: () => ({
          get fillStyle() {
            return fill
          },
          set fillStyle(next: string) {
            if (next.startsWith('rgba(')) fill = next
          },
          clearRect: () => undefined,
          fillRect: () => undefined,
          getImageData: () => {
            const [r, g, b, a] = fill.slice(5, -1).split(',').map(Number)
            return { data: [r!, g!, b!, Math.round(a! * 255)] }
          }
        })
      }
    }
  }
  for (const el of inputs) {
    el.root = doc
    el.parentElement = body
  }
  const window: Record<string, unknown> = {
    innerWidth: 800,
    innerHeight: 600,
    location: { origin: ORIGIN },
    getComputedStyle: (el: FakeElement) => el.style,
    setTimeout: (run: () => void) => setTimeout(run, 5),
    clearTimeout,
    IntersectionObserver: class {
      constructor(private readonly tell: (entries: unknown[]) => void) {}
      observe(el: FakeInput) {
        if (el.engine !== 'silent') queueMicrotask(() => this.tell([el.engine]))
      }
      disconnect() {}
    }
  }
  window['top'] = window
  const context = { window, document: doc, Element: FakeElement, HTMLInputElement: FakeInput, Event: class { constructor(readonly type: string) {} } }
  const run = <T>(script: string) => runInNewContext(script, context) as Promise<T>
  const read = async () => Array.from(await run<Array<{ usable: boolean }>>(readContactScript()), (hint) => hint.usable)
  const write = async (origin = ORIGIN) => Array.from(await run<number[]>(writeContactScript(inputs.map((_el, index) => ({ index, value: `v${index}` })), origin)))
  return { window, doc, read, write }
}

const other = (patch: Partial<FakeElement> & { style?: Style }) => Object.assign(new FakeElement(), { tagName: 'DIV' }, patch)

/** One change each: the field is then not one the person sees. */
const HIDDEN: Record<string, (el: FakeInput) => void> = {
  'the engine says it is covered, transparent or transformed': (el) => (el.engine = { isVisible: false, intersectionRatio: 1 }),
  'the engine cannot tell': (el) => (el.engine = { intersectionRatio: 1 }),
  'only a part of it is in view': (el) => (el.engine = { isVisible: true, intersectionRatio: 0.5 }),
  'the engine never answers': (el) => (el.engine = 'silent'),
  'hidden by the page’s own styles': (el) => (el.shown = false),
  'not connected': (el) => (el.isConnected = false),
  'type hidden': (el) => (el.type = 'hidden'),
  disabled: (el) => (el.disabled = true),
  'read only': (el) => (el.readOnly = true),
  filled: (el) => (el.value = 'x'),
  narrow: (el) => (el.rect = box(20, 100, 30, 30)),
  flat: (el) => (el.rect = box(20, 100, 200, 10)),
  'left of the window': (el) => (el.rect = box(-10000, 20)),
  'above the window': (el) => (el.rect = box(20, -100)),
  'right of the window': (el) => (el.rect = box(10000, 20)),
  'under the window': (el) => (el.rect = box(20, 100000)),
  masked: (el) => (el.style['maskImage'] = 'linear-gradient(transparent, transparent)'),
  clipped: (el) => (el.style['clipPath'] = 'inset(0 90% 0 0)'),
  'a font too small': (el) => (el.style['fontSize'] = '0px'),
  'text pushed out': (el) => (el.style['textIndent'] = '-9999px'),
  'letters collapsed': (el) => (el.style['letterSpacing'] = '-100px'),
  'a line far taller than the field': (el) => (el.style['lineHeight'] = '500px'),
  'text shown as dots': (el) => (el.style['webkitTextSecurity'] = 'disc'),
  'glyphs scaled away': (el) => (el.style['fontSizeAdjust'] = '0'),
  'no room for the text': (el) => (el.style['paddingLeft'] = '190px'),
  'clear text': (el) => (el.style['color'] = CLEAR),
  'text of the colour of the field': (el) => (el.style['color'] = WHITE),
  'a colour that cannot be read': (el) => (el.style['color'] = 'color(unknown)'),
  'a picture behind': (el) => ((el.style['backgroundColor'] = CLEAR), (el.under = [other({ tagName: 'IMG' })])),
  'a gradient behind': (el) => (el.style['backgroundImage'] = 'linear-gradient(black, black)'),
  'the colour of the text painted behind by another element': (el) => {
    el.style['backgroundColor'] = CLEAR
    el.under = [other({ style: { backgroundColor: BLACK, backgroundImage: 'none' } })]
  },
  'nothing shows that a field is there': (el) => ((el.style['backgroundColor'] = CLEAR), (el.style['borderTopWidth'] = '0px')),
  'something else answers at its place': (el) => (el.hit = other({}))
}

describe('the contact details are written only into a field the person sees', () => {
  it('reads and writes a field that is seen', async () => {
    const field = new FakeInput()
    const page = pageWith(field)
    expect(await page.read()).toEqual([true])
    expect(await page.write()).toEqual([0])
    expect([field.value, field.events]).toEqual(['v0', ['input', 'change']])
  })

  it.each(Object.entries(HIDDEN))('takes nothing: %s', async (_name, hide) => {
    const first = new FakeInput()
    const field = new FakeInput()
    field.rect = box(20, 100)
    const page = pageWith(first, field)
    hide(field)
    expect(await page.read()).toEqual([true, false])
    expect(await page.write()).toEqual([0])
    expect(field.events).toEqual([])
  })

  it('looks again before each value: what the page did on the first one is seen', async () => {
    const first = new FakeInput()
    const second = new FakeInput()
    second.rect = box(20, 100)
    first.onInput = () => (second.engine = { isVisible: false, intersectionRatio: 1 })
    const page = pageWith(first, second)
    expect(await page.read()).toEqual([true, true])
    expect(await page.write()).toEqual([0])
    expect(second.value).toBe('')
  })

  it('never writes a field that was not seen when the form was read, even once it shows', async () => {
    const field = new FakeInput()
    field.shown = false
    const page = pageWith(field)
    await page.read()
    field.shown = true
    expect(await page.write()).toEqual([])
  })

  it('writes nothing over what appeared meanwhile, on another origin, in a frame, or twice', async () => {
    const field = new FakeInput()
    const page = pageWith(field)
    await page.read()
    field.value = 'typed'
    expect(await page.write()).toEqual([])
    field.value = ''
    await page.read()
    expect(await page.write('https://elsewhere.example')).toEqual([])
    await page.read()
    page.window['top'] = {}
    expect(await page.write()).toEqual([])
    page.window['top'] = page.window
    await page.read()
    await page.write()
    field.value = ''
    expect(await page.write()).toEqual([])
  })

  it('reads nothing when no field has the focus', async () => {
    const page = pageWith(new FakeInput())
    page.doc.activeElement = null
    expect(await page.read()).toEqual([])
  })
})
