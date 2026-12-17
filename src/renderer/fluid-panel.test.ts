// The windows of their own shrink down to 420 px: their text follows the width of the window (container units) instead of staying at its large size,
// and the task manager drops its least useful columns before its controls wrap over each other.

import { describe, expect, it } from 'vitest'
import settingsCss from './settings.css?raw'
import taskManagerSource from './taskmanager.tsx?raw'

describe('fluid text of the windows of their own', () => {
  it('defines fluid sizes that never go under the floor nor over the token they come from', () => {
    for (const name of ['s', 'm', 'l', 'xl']) {
      const rule = new RegExp(`--tf-${name}: clamp\\((\\d+(?:\\.\\d+)?)px, [^,]*cqi[^,]*, var\\(--t-${name}\\)\\);`).exec(settingsCss)
      expect(rule, `--tf-${name}`).not.toBeNull()
      expect(Number(rule![1])).toBeGreaterThanOrEqual(11)
    }
  })

  it('makes the task manager a size container and reads only fluid sizes in its texts', () => {
    expect(settingsCss).toMatch(/\.fluid-panel \{\s*container-type: inline-size;/)
    expect(taskManagerSource).toContain('task-manager fluid-panel')
    const rules = settingsCss.split('\n').filter((line) => /^\.task-(manager table|title|summary b|total|actions \.button)\b/.test(line))
    expect(rules.length).toBeGreaterThanOrEqual(5)
    for (const line of rules) expect(line, line).not.toMatch(/font-size: \d/)
  })

  it('hides the columns by container width, and marks them in the table', () => {
    expect(settingsCss).toMatch(/@container \(max-width: 560px\)[^]*\.col-pid \{ display: none; \}/)
    expect(settingsCss).toMatch(/@container \(max-width: 480px\)[^]*\.col-space \{ display: none; \}/)
    expect(taskManagerSource).toContain("narrow: 'col-pid'")
    expect(taskManagerSource).toContain('task-space col-space')
  })
})
