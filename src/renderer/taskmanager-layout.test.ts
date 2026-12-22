// The Task Manager fits its window: the name column takes what the figures leave at every width (and is cut with an ellipsis), the headers may wrap instead of
// pushing the last column out, and the text stays on the tokens of the type scale.

import { describe, expect, it } from 'vitest'
import css from './settings.css?raw'

/** The rules of the sheet outside any at-rule block, where the layout of every width lives. */
const everyWidth = css.replace(/@(container|media)[^{]*\{([^{}]*\{[^{}]*\}|[^{}]*?\/\*[\s\S]*?\*\/)*[^{}]*\}/g, '')
const rule = (selector: string): string => [...everyWidth.matchAll(/^([^\n{}]+)\{([^}]*)\}/gm)].filter((m) => m[1]!.trim() === selector).map((m) => m[2]!).join(';')

describe('the Task Manager layout', () => {
  it('gives the name what the figures leave, at every width', () => {
    expect(rule('.task-manager .name')).toMatch(/width: 100%.*max-width: 0/)
    expect(rule('.task-manager .name')).toContain('text-overflow: ellipsis')
  })

  it('lets a long column header wrap', () => {
    expect(rule('.task-sort')).toContain('white-space: normal')
  })

  it('takes its text sizes from the type scale, never a figure', () => {
    const own = css.split('\n').filter((line) => /^\s*\.task-/.test(line))
    expect(own.join('\n')).not.toMatch(/font-size: *[\d.]+px/)
    expect(rule('.task-summary b')).toContain('var(--t-l)')
  })
})
