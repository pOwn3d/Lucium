// The shortest stroke of a gesture, and the actions the person may bind to a shape (gestures.ts).

import { describe, expect, it } from 'vitest'
import {
  cleanGestureActions, cleanGestureStep, GESTURE_ACTIONS, GESTURE_SCRIPTS, GESTURE_STEP, GESTURE_STEP_MAX, GESTURE_STEP_MIN, gestureAction, gesturePath, gesturesSummary
} from './gestures'
import { NO_PAGE_TOOLS, samePageTools } from './page-tools'
import { pageToolsFor } from './page-tools-for'
import { defaultSettings } from './model'
import { createInitialState, reduce } from './sidebar'

describe('the shortest stroke', () => {
  it('is taken from the lowest bound to the highest', () => {
    expect(cleanGestureStep(GESTURE_STEP_MIN)).toBe(12)
    expect(cleanGestureStep(GESTURE_STEP_MAX)).toBe(64)
  })

  it('is refused out of the bounds, or when it is no whole number', () => {
    for (const bad of [11, 65, 0, -24, 30.5, Number.NaN, Number.POSITIVE_INFINITY, '30', null, undefined]) expect(cleanGestureStep(bad), String(bad)).toBe(GESTURE_STEP)
  })

  it('decides what a move draws: shorter than it, nothing', () => {
    expect(gesturePath([[0, 0], [GESTURE_STEP_MIN - 1, 0]], GESTURE_STEP_MIN)).toBe('')
    expect(gesturePath([[0, 0], [GESTURE_STEP_MIN, 0]], GESTURE_STEP_MIN)).toBe('R')
    expect(gesturePath([[0, 0], [GESTURE_STEP_MAX - 1, 0]], GESTURE_STEP_MAX)).toBe('')
    expect(gesturePath([[0, 0], [GESTURE_STEP_MAX, 0]], GESTURE_STEP_MAX)).toBe('R')
  })

  it('reaches a page only when it is not the default and the page has the gestures, and a change of it is a change of tools', () => {
    const settings = { ...defaultSettings(), mouseGestures: true, mouseGestureStep: 40 }
    const tools = pageToolsFor(settings, 'https://example.org/', false)
    expect(tools.gestureStep).toBe(40)
    expect(samePageTools(tools, { ...tools, gestureStep: 44 })).toBe(false)
    expect(pageToolsFor({ ...settings, mouseGestureStep: GESTURE_STEP }, 'https://example.org/', false).gestureStep).toBeUndefined()
    const excluded = pageToolsFor({ ...settings, mouseGestureExcludedHosts: ['example.org'] }, 'https://example.org/', false)
    expect(excluded.mouseGestures).toBe(false)
    expect(excluded.gestureStep).toBeUndefined()
    expect(NO_PAGE_TOOLS.gestureStep).toBeUndefined()
  })

  it('is written in the script of the page, and never anything else than a number within the bounds', () => {
    expect(GESTURE_SCRIPTS.install('n', 40)).toContain('let minStroke = 40;')
    expect(GESTURE_SCRIPTS.install('n', 1000)).toContain(`let minStroke = ${GESTURE_STEP};`)
    expect(GESTURE_SCRIPTS.install('n', '1;alert(1)' as never)).not.toContain('alert(1)')
  })

  it('is followed by the script, and taken anew by a script already in the page', () => {
    const listeners: Record<string, (event: object) => void> = {}
    const lines: string[] = []
    const scope: { __lucium_tools?: object } = {}
    const run = (code: string): void => {
      const context = { scale: () => {}, beginPath: () => {}, moveTo: () => {}, lineTo: () => {}, stroke: () => {} }
      const document = { addEventListener: () => {}, documentElement: { append: () => {} }, createElement: () => ({ style: {}, getContext: () => context, remove: () => {} }) }
      new Function('self', 'console', 'addEventListener', 'removeEventListener', 'document', 'window', 'innerWidth', 'innerHeight', code)(
        scope, { debug: (line: string) => lines.push(line) }, (type: string, listener: (event: object) => void) => void (listeners[type] = listener), () => {}, document, { devicePixelRatio: 1 }, 800, 600
      )
    }
    const draw = (length: number): string => {
      listeners['mousedown']!({ isTrusted: true, button: 2, clientX: 100, clientY: 100 })
      listeners['mousemove']!({ buttons: 2, clientX: 100 + length, clientY: 100 })
      listeners['mouseup']!({ isTrusted: true, button: 2, clientX: 100 + length, clientY: 100 })
      return (JSON.parse(lines.at(-1)!.replace(/^[^{]*/, '')) as { path: string }).path
    }
    run(GESTURE_SCRIPTS.install('n', 40))
    expect(draw(39)).toBe('')
    expect(draw(40)).toBe('R')
    run(GESTURE_SCRIPTS.install('n', 12))
    expect(draw(12)).toBe('R')
  })
})

describe('the actions bound to the shapes', () => {
  it.each(['close-others', 'pin', 'find'] as const)('offers %s, and a shape bound to it runs it', (action) => {
    expect(GESTURE_ACTIONS).toContain(action)
    expect(cleanGestureActions({ UD: action })).toEqual({ UD: action })
    expect(gestureAction('UD', { UD: action })).toBe(action)
  })

  it('keeps the other shapes as they were, and lets one be switched off', () => {
    expect(gestureAction('L', { UD: 'pin' })).toBe('back')
    expect(gestureAction('L', { L: 'none' })).toBeNull()
  })

  it('drops an unknown shape, an unknown action, a choice that is the one of origin, and what is no list at all', () => {
    expect(cleanGestureActions({ U: 'pin', L: 'format-disk', R: 'forward', __proto__x: 'pin', D: 3 })).toEqual({})
    for (const bad of [null, undefined, 'pin', ['pin']]) expect(cleanGestureActions(bad)).toEqual({})
  })

  it('is what the summary of the settings says', () => {
    expect(gesturesSummary({ L: 'pin', R: 'none' })).toMatch(/^←\s:\sÉpingler l’onglet/)
    expect(gesturesSummary({ R: 'none' })).not.toMatch(/→\s:\sPage suivante/)
  })
})

describe('the saved settings', () => {
  it('keep caret browsing a boolean, and read the gesture settings through their bounds', () => {
    let n = 0
    const ctx = { now: 1, newId: () => `id${++n}` }
    const read = (patch: object) => reduce(createInitialState(ctx), { type: 'settings/update', patch: patch as never }, ctx).settings
    expect(read({ caretBrowsing: 'yes' }).caretBrowsing).toBe(false)
    expect(read({ caretBrowsing: true }).caretBrowsing).toBe(true)
    expect(read({ mouseGestureStep: 500 }).mouseGestureStep).toBe(GESTURE_STEP)
    expect(read({ mouseGestureActions: { L: 'format-disk', UD: 'pin' } }).mouseGestureActions).toEqual({ UD: 'pin' })
  })
})
