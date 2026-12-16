// @vitest-environment happy-dom
// The note of the suggestions of the command bar is said once (mockup N11): closing the bar that showed it marks it read.

import { afterEach, describe, expect, it } from 'vitest'
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { useSeenOnClose } from './useSeenOnClose'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | null = null
let marked = 0

function Note({ shown }: { shown: boolean }) {
  useSeenOnClose(shown, () => marked++)
  return null
}

const draw = (shown: boolean): void => {
  root ??= createRoot(document.createElement('div'))
  act(() => root!.render(createElement(Note, { shown })))
}
const close = (): void => {
  act(() => root?.unmount())
  root = null
}

afterEach(() => {
  close()
  marked = 0
})

describe('a note that is said once', () => {
  it('is marked read when the surface closes, not while it shows', () => {
    draw(true)
    expect(marked).toBe(0)
    close()
    expect(marked).toBe(1)
  })

  it('is marked read even if the text that showed it was erased before closing', () => {
    draw(true)
    draw(false)
    close()
    expect(marked).toBe(1)
  })

  it('is left unread when it never showed', () => {
    draw(false)
    close()
    expect(marked).toBe(0)
  })
})
