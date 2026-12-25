import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

// The headers of the mini window and of the application window drag their window, and their notice lies over the whole of them, after their buttons.
// `app-region` is inherited: left to itself the notice, even unseen, is one more drag zone on top, and no button of the header can be clicked.
const css = readFileSync(fileURLToPath(new URL('./little.css', import.meta.url)), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

/** The `-webkit-app-region` a rule of exactly this selector declares. */
const region = (selector: string): string | undefined => {
  const body = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find(([, selectors]) => selectors!.trim() === selector)?.[2]
  return body?.match(/-webkit-app-region:\s*([a-z-]+)/)?.[1]
}

describe('the notice over a header that drags its window', () => {
  it('is no zone of its own at rest, so that the buttons under it take the click', () => {
    expect(region('.header-notice')).toBe('initial')
  })

  it('takes the pointer only while it shows', () => {
    expect(region('.header-notice.shown')).toBe('no-drag')
  })
})
