// What runs in a page to judge the `css` of a `declarativeContent` condition. Run in an isolated world of Lucium's, which the page cannot reach; the
// extension is told nothing: the answer goes to the main process, which only greys or not the button. Self-contained on purpose: Electron serializes it.

/**
 * The selectors that find a displayed element, as soon as they are not `previous` (at once when `previous` is null). Null when a later call takes over.
 * The document itself only: not its frames, not its shadow trees.
 */
export function watchSelectorsInPage(selectors: string[], previous: string[] | null): Promise<string[] | null> {
  const world = globalThis as unknown as { __luciumShowStop?: () => void }
  world.__luciumShowStop?.()
  const refused = new Set<string>()
  // `display: none` on the element or above it, as on the platform: an element that takes no room that way is not there.
  const displayed = (element: Element): boolean => {
    for (let at: Element | null = element; at; at = at.parentElement) if (getComputedStyle(at).display === 'none') return false
    return true
  }
  const finds = (selector: string): boolean => {
    try {
      return Array.from(document.querySelectorAll(selector)).some(displayed)
    } catch (error) {
      if (!refused.has(selector)) console.warn('[lucium] a selector of declarativeContent cannot be read:', selector, error)
      refused.add(selector)
      return false
    }
  }
  return new Promise((resolve) => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const finish = (value: string[] | null): void => {
      observer.disconnect()
      document.removeEventListener('load', later, true)
      clearTimeout(timer)
      delete world.__luciumShowStop
      resolve(value)
    }
    const judge = (): void => {
      timer = undefined
      const now = selectors.filter(finds)
      if (previous === null || JSON.stringify(now) !== JSON.stringify(previous)) finish(now)
    }
    // A page that changes all the time is judged at most four times a second.
    const later = (): void => {
      timer ??= setTimeout(judge, 250)
    }
    const observer = new MutationObserver(later)
    world.__luciumShowStop = () => finish(null)
    observer.observe(document, { subtree: true, childList: true, attributes: true })
    // A stylesheet that arrives changes what is displayed without changing the tree.
    document.addEventListener('load', later, true)
    judge()
  })
}
