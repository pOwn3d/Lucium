// The walk of a page from top to bottom, run in the page: it makes lazy images load and shows how far an endless page goes. Shared by the
// full-page capture (electron-page-scripts.ts) and the Markdown export (markdown-picker.ts), so that both read the same page. A leaf: it
// builds a string and imports nothing, so that the isolated-world code can use it without Electron.

/** Pages taller than this are not walked past it (a capture raises it: `CAPTURE_MAX_HEIGHT`): a 100 000 px page would exhaust memory. */
export const SCROLL_WALK_MAX_HEIGHT = 16_000
/** The walk makes at most this many steps, one window each: an endless page ends here. */
export const SCROLL_WALK_MAX_STEPS = 80
/** What the page is given after each step to load what came into view. */
export const SCROLL_WALK_STEP_MS = 120

/**
 * An expression for the page: it finds the main scroller (the document, or the widest and tallest element that scrolls and is bigger than the
 * window), walks it one window at a time (at most `maxSteps` steps, `SCROLL_WALK_MAX_STEPS` unless the caller asks for more, never past `maxHeight`), leaves it at the bottom, and resolves
 * with `{ view, inner, extra, across, size, jump, restore }`: the size of the window, whether the scroller is an element of its own, how far it can go down and across, what it holds and its height,
 * the functions that move it at once and put it back where it was. The caller restores it, once it has read what the walk loaded.
 */
export function scrollWalkSource(maxHeight: number, maxSteps: number = SCROLL_WALK_MAX_STEPS): string {
  return `(async () => {
    const view = { width: innerWidth, height: innerHeight }
    const scrolls = (el) => {
      const style = getComputedStyle(el)
      return /(auto|scroll|overlay)/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 1 && el.clientWidth >= view.width * 0.5 && el.clientHeight >= view.height * 0.5
    }
    const root = document.scrollingElement || document.documentElement
    let scroller = root
    // A document that overflows by a little (a margin, a footer under a block as tall as the window) still scrolls mostly inside that block.
    const rootRoom = Math.max(0, root.scrollHeight - view.height)
    if (rootRoom <= view.height * 0.25) {
      let best = rootRoom
      for (const el of document.body ? document.body.querySelectorAll('*') : []) {
        // In a document that scrolls too, only a block that takes most of the window: a small box in the page is not the page.
        if (!scrolls(el) || (rootRoom > 1 && el.clientHeight < view.height * 0.75)) continue
        const room = el.scrollHeight - el.clientHeight
        if (room > best) { best = room; scroller = el }
      }
    }
    const start = scroller.scrollTop
    const startLeft = scroller.scrollLeft
    // How much a block of its own holds beyond its width; what it hides on purpose (\`overflow-x: hidden\`) is not part of the page as shown.
    const across = () => scroller !== root && /(auto|scroll|overlay)/.test(getComputedStyle(scroller).overflowX) ? Math.max(0, scroller.scrollWidth - scroller.clientWidth) : 0
    const extra = () => Math.max(0, scroller.scrollHeight - scroller.clientHeight)
    const limit = ${maxHeight}
    const step = Math.max(200, scroller.clientHeight || view.height)
    let top = 0
    for (let i = 0; i < ${maxSteps} && !globalThis.luciumCaptureStop && top <= extra() && view.height + extra() < limit + step; i++) {
      scroller.scrollTop = top
      await new Promise((done) => setTimeout(done, ${SCROLL_WALK_STEP_MS}))
      top += step
    }
    scroller.scrollTop = extra()
    await new Promise((done) => setTimeout(done, 150))
    // At once, whatever \`scroll-behavior\` the page asks: a picture taken during a smooth scroll shows the wrong part.
    const jump = (top, left = 0) => scroller.scrollTo({ top, left, behavior: 'instant' })
    const size = () => ({ content: scroller.scrollHeight, block: scroller.clientHeight, across: across(), breadth: scroller.clientWidth })
    return { view, inner: scroller !== root, extra, across, size, jump, restore: () => jump(start, startLeft) }
  })()`
}
