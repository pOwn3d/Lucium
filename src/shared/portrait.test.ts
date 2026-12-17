import { describe, expect, it } from 'vitest'
import { PORTRAIT_CANVAS, PORTRAIT_MARGIN, portraitScript, portraitLayout } from './portrait'

describe('portraitLayout', () => {
  it('fits a wide capture to the width the margins leave, centred', () => {
    const l = portraitLayout({ width: 2000, height: 1000 })!
    expect(l.width).toBe(PORTRAIT_CANVAS.width - PORTRAIT_MARGIN * 2)
    expect(l.height).toBe(460)
    expect(l.x).toBe(PORTRAIT_MARGIN)
    expect(l.y).toBe(Math.round((PORTRAIT_CANVAS.height - 460) / 2))
  })

  it('fits a tall capture to the height, and never enlarges a small one', () => {
    const tall = portraitLayout({ width: 1000, height: 6000 })!
    expect(tall.height).toBe(PORTRAIT_CANVAS.height - PORTRAIT_MARGIN * 2)
    expect(tall.width).toBe(Math.round((1000 * tall.height) / 6000))
    expect(portraitLayout({ width: 300, height: 200 })).toEqual({ x: 390, y: 860, width: 300, height: 200 })
  })

  it('has nothing to place for an empty picture', () => {
    for (const size of [{ width: 0, height: 100 }, { width: 100, height: 0 }, { width: NaN, height: 5 }]) expect(portraitLayout(size)).toBeNull()
  })
})

describe('portraitScript', () => {
  const layout = { x: 1, y: 2, width: 3, height: 4 }

  /** Runs the script on a canvas that writes down what is asked of it. */
  async function draw(color: string | null): Promise<{ canvas: { width: number; height: number }; calls: unknown[][]; stops: unknown[]; out: unknown }> {
    const calls: unknown[][] = []
    const stops: unknown[] = []
    const context = new Proxy({} as Record<string, unknown>, {
      get: (_target, name) => (name === 'createRadialGradient' ? () => ({ addColorStop: (_at: number, stop: string) => stops.push(stop) }) : (...args: unknown[]) => void calls.push([name, ...args])),
      set: () => true
    })
    const canvas = { width: 0, height: 0, getContext: () => context, toDataURL: (type: string) => `data:${type};base64,AA==` }
    class Image {
      onload: () => void = () => undefined
      set src(_value: string) {
        queueMicrotask(() => this.onload())
      }
    }
    const run = new Function('document', 'Image', `return ${portraitScript('data:image/png;base64,AA==', layout, color)}`) as (document: unknown, image: unknown) => Promise<unknown>
    const out = await run({ createElement: () => canvas }, Image)
    return { canvas, calls, stops, out }
  }

  it('draws on a canvas of the portrait’s size, the capture where the layout puts it, and answers a PNG', async () => {
    const drawn = await draw('#3366cc')
    expect([drawn.canvas.width, drawn.canvas.height]).toEqual([PORTRAIT_CANVAS.width, PORTRAIT_CANVAS.height])
    expect(drawn.calls.find(([name]) => name === 'drawImage')?.slice(2)).toEqual([1, 2, 3, 4])
    expect(drawn.out).toBe('data:image/png;base64,AA==')
  })

  it('paints the site’s colour, or a neutral one when the page declares none or something that is not a colour', async () => {
    expect((await draw('#3366cc')).stops).toEqual(['#3366cc', '#1c3870'])
    for (const bad of [null, 'red', 'url(javascript:1)', '#12']) expect((await draw(bad)).stops[0], String(bad)).toBe('#26262e')
  })

  // The colour is the page's own (its theme-color) and is written into a script: a value that only starts or ends like a colour would carry
  // the rest of the page's text into it.
  it('takes a colour only when it is one from end to end, and writes nothing of a value that is not', () => {
    for (const bad of ["#3366cc');alert(1);('", 'x#3366cc', '#3366ccff']) {
      const script = portraitScript('data:image/png;base64,AA==', layout, bad)
      expect(script, bad).toContain('#26262e')
      expect(script, bad).not.toContain(bad)
    }
  })
})
