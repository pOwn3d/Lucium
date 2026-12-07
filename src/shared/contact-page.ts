// Reading and writing a form for the contact details of the vault: real data, so a field takes a value only when the person can see it, and
// every doubt is a refusal. The functions carry no variable of their own scope ("self-contained", as in login-form.ts): they run as their
// source in an isolated world of the main frame, and the test runs them in a node `vm` against a stand-in for the DOM.
//
// Two looks, both needed, when the form is read and again right before each value is written (writing runs the page's code, which may move
// or cover the next field):
// - the engine's own (`IntersectionObserver` with `trackVisibility`): says no for a field out of the window, covered by anything (elements
//   that let the pointer through and closed shadow trees included), transparent, filtered, blended or transformed;
// - ours (`plain`), for what the engine lets through: masks and partial clips, a text one could not read, a field with no outline in sight.

/** No DOM library in the node build: the page's objects are only ever used through the few members below. */
type Dom = any
declare const Element: Dom
declare const HTMLInputElement: Dom

export function contactToolkit(win: Dom, doc: Dom) {
  const attribute = (el: Dom, name: string): string => {
    const value = Element.prototype.getAttribute.call(el, name)
    return typeof value === 'string' ? value : ''
  }
  const above = (el: Dom): Dom => el.assignedSlot || el.parentElement || (el.getRootNode && el.getRootNode().host) || null
  const px = (value: string): number => parseFloat(value) || 0

  /** A CSS colour as red, green, blue (0 to 255) and alpha (0 to 1), whatever its notation: painted on one pixel. Null when it cannot be told. */
  let brush: Dom
  const rgba = (colour: string): number[] | null => {
    if (brush === undefined) {
      const canvas = doc.createElement('canvas')
      canvas.width = canvas.height = 1
      brush = canvas.getContext('2d', { willReadFrequently: true }) || null
    }
    if (!brush || !colour) return null
    brush.clearRect(0, 0, 1, 1)
    // A notation the canvas does not know leaves the colour it had: the marker then comes out.
    brush.fillStyle = 'rgba(1, 2, 3, 0.5)'
    const marker = brush.fillStyle
    brush.fillStyle = colour
    if (brush.fillStyle === marker) return null
    brush.fillRect(0, 0, 1, 1)
    const [r, g, b, a] = brush.getImageData(0, 0, 1, 1).data
    return [r, g, b, a / 255]
  }
  const luminance = (colour: number[]): number => {
    const [r, g, b] = [0, 1, 2].map((i) => {
      const s = colour[i]! / 255
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
  }
  const contrast = (a: number[], b: number[]): number => {
    const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
    return (light! + 0.05) / (dark! + 0.05)
  }
  /** The colour painted by `layers` (topmost first): the first one that is mostly opaque, else white. Null over a picture or a gradient. */
  const groundOf = (layers: Dom[]): number[] | null => {
    for (const layer of layers) {
      if (['IMG', 'CANVAS', 'VIDEO', 'IFRAME', 'OBJECT', 'EMBED', 'svg'].includes(layer.tagName)) return null
      const style = win.getComputedStyle(layer)
      if (style.backgroundImage && style.backgroundImage !== 'none') return null
      const colour = rgba(style.backgroundColor)
      if (!colour) return null
      if (colour[3]! >= 0.6) return colour
    }
    return [255, 255, 255]
  }
  /** What is painted behind the field: what lies under it at its centre, which is more than its ancestors. */
  const behind = (el: Dom, box: Dom): Dom[] => {
    const stack = Array.from((el.getRootNode ? el.getRootNode() : doc).elementsFromPoint(box.left + box.width / 2, box.top + box.height / 2)) as Dom[]
    const at = stack.indexOf(el)
    return at < 0 ? [] : stack.slice(at + 1)
  }
  /** Whether a value written in the field would be read there: a font and a room for it, and a colour apart from the ground behind it. */
  const readable = (el: Dom, box: Dom): boolean => {
    const style = win.getComputedStyle(el)
    if (!(px(style.fontSize) >= 8) || Math.abs(px(style.textIndent)) > 16 || Math.abs(px(style.letterSpacing)) > 8) return false
    if (px(style.lineHeight) > box.height * 2) return false
    for (const value of [style.webkitTextSecurity, style.fontSizeAdjust]) if (value && value !== 'none') return false
    if (box.width - px(style.paddingLeft) - px(style.paddingRight) < 24 || box.height - px(style.paddingTop) - px(style.paddingBottom) < 8) return false
    const text = rgba(style.webkitTextFillColor || style.color)
    const ground = groundOf([el, ...behind(el, box)])
    return !!text && text[3]! >= 0.6 && !!ground && contrast(text, ground) >= 2
  }
  /** Whether one sees that there is a field before anything is in it: a border or a ground of its own, on it or on a wrapper that hugs it. */
  const outlined = (el: Dom, box: Dom): boolean => {
    for (let node = el; node; node = above(node)) {
      const around = node.getBoundingClientRect()
      if (around.width > box.width + 96 || around.height > box.height + 32) return false
      const outside = groundOf(node === el ? behind(el, box) : [above(node)].filter(Boolean))
      if (!outside) continue
      const style = win.getComputedStyle(node)
      const stands = (value: string): boolean => {
        const colour = rgba(value)
        return !!colour && colour[3]! >= 0.3 && contrast(colour, outside) >= 1.1
      }
      if (stands(style.backgroundColor)) return true
      for (const side of ['Top', 'Right', 'Bottom', 'Left']) {
        if (px(style[`border${side}Width`]) >= 1 && style[`border${side}Style`] !== 'none' && stands(style[`border${side}Color`])) return true
      }
    }
    return false
  }
  const masked = (el: Dom): boolean => {
    for (let node = el; node; node = above(node)) {
      const style = win.getComputedStyle(node)
      for (const value of [style.maskImage, style.webkitMaskImage, style.clipPath, style.clip]) if (value && value !== 'none' && value !== 'auto') return true
    }
    return false
  }
  const POINTS = [[0.5, 0.5], [0.1, 0.5], [0.9, 0.5], [0.5, 0.2], [0.5, 0.8]]
  /** Our own look at the field, as it is this instant. */
  const plain = (el: Dom): boolean => {
    if (!el.isConnected || el.type === 'hidden' || el.disabled || el.readOnly || typeof el.checkVisibility !== 'function') return false
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true })) return false
    const box = el.getBoundingClientRect()
    if (!(box.width >= 40 && box.height >= 12)) return false
    if (!(box.left >= 0 && box.top >= 0 && box.right <= win.innerWidth && box.bottom <= win.innerHeight)) return false
    if (masked(el) || !readable(el, box) || !outlined(el, box)) return false
    const root = el.getRootNode ? el.getRootNode() : doc
    return POINTS.every(([x, y]) => root.elementFromPoint(box.left + box.width * x!, box.top + box.height * y!) === el)
  }
  /** The engine's look: all of the field, and nothing over it. No answer, or an engine that cannot tell, is a no. */
  const unobstructed = (el: Dom): Promise<boolean> =>
    new Promise((resolve) => {
      let observer: Dom
      const end = (answer: boolean): void => {
        win.clearTimeout(timer)
        observer?.disconnect()
        resolve(answer)
      }
      const timer = win.setTimeout(() => end(false), 1000)
      observer = new win.IntersectionObserver((entries: Dom[]) => {
        const last = entries[entries.length - 1]
        end(last.isVisible === true && last.intersectionRatio >= 0.99)
      }, { trackVisibility: true, delay: 100, threshold: [0, 0.99, 1] })
      observer.observe(el)
    })
  /** Whether the person sees the field. Ours comes after the wait, so that nothing runs between it and what the caller does next. */
  const seen = async (el: Dom): Promise<boolean> => (await unobstructed(el)) && plain(el)
  const describe = (el: Dom, index: number, usable: boolean) => ({
    index,
    tag: el.tagName === 'TEXTAREA' ? 'textarea' : 'input',
    type: el.tagName === 'INPUT' ? (attribute(el, 'type') || 'text').toLowerCase() : '',
    name: attribute(el, 'name'),
    id: attribute(el, 'id'),
    autocomplete: attribute(el, 'autocomplete'),
    placeholder: attribute(el, 'placeholder'),
    label: String((el.labels && el.labels[0] ? el.labels[0].textContent : attribute(el, 'aria-label')) || ''),
    usable
  })
  return { seen, describe }
}

export type ContactToolkit = ReturnType<typeof contactToolkit>

/**
 * The fields of the form of the field the right click focused (else of the page, when that field has no form). Nothing is marked on the page:
 * the elements are kept in this world, which the page's scripts do not see. No focused field: nothing, rather than a guess from coordinates.
 */
export async function readContactAgent(kit: ContactToolkit, win: any, doc: any): Promise<unknown[]> {
  win.contactFields = []
  const at = doc.activeElement
  if (!at || (at.tagName !== 'INPUT' && at.tagName !== 'TEXTAREA')) return []
  // Through the prototype: a field of the form named `querySelectorAll` would shadow the method.
  const fields = Array.from(Element.prototype.querySelectorAll.call(at.form || doc.body, 'input, textarea')).slice(0, 300) as any[]
  const kept: any[] = []
  const hints = await Promise.all(
    fields.map(async (el, index) => {
      const usable = el.value === '' && (await kit.seen(el))
      // A field not seen now is never written, even if the page shows it later.
      kept[index] = usable ? el : null
      return kit.describe(el, index, usable)
    })
  )
  win.contactFields = kept
  return hints
}

/** Writes the values while the page is still on `origin`, each field looked at again right before. Answers the indexes written. */
export async function writeContactAgent(kit: ContactToolkit, win: any, plan: Array<{ index: number; value: string }>, origin: string): Promise<number[]> {
  const fields = win.contactFields || []
  win.contactFields = []
  const written: number[] = []
  if (win.top !== win) return written
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
  for (const { index, value } of plan) {
    const el = fields[index]
    if (!el || el.tagName !== 'INPUT' || !(await kit.seen(el))) continue
    // Asked after the wait: the page may have written in the field, or moved to another address.
    if (el.value !== '' || win.location.origin !== origin) continue
    if (setter) setter.call(el, value)
    else el.value = value
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
    written.push(index)
  }
  return written
}

const toolkit = (): string => `(${contactToolkit.toString()})(window, document)`

export const readContactScript = (): string => `(${readContactAgent.toString()})(${toolkit()}, window, document)`

/** The plan and the origin go in as JSON, so that nothing of them can be code. */
export const writeContactScript = (plan: ReadonlyArray<{ index: number; value: string }>, origin: string): string =>
  `(${writeContactAgent.toString()})(${toolkit()}, window, ${JSON.stringify(plan)}, ${JSON.stringify(origin)})`
