// Every command of the command bar has an icon of the family, and the commands that are not one thing alike do not share the bolt (SPEC § 19.8).

import { describe, expect, it } from 'vitest'
import { readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { ACTION_ICON_NAMES } from './command-action-icons'

const files = new Set(readdirSync(fileURLToPath(new URL('../renderer/ui/icons', import.meta.url))))

describe('the icon of each command of the bar', () => {
  it('names a file of the family for every command', () => {
    for (const [action, name] of Object.entries(ACTION_ICON_NAMES)) expect(files.has(`lucium-${name}.svg`), `${action} → ${name}`).toBe(true)
  })

  // Design choice 3: every « Vider le cache » shows the broom, the bin is for erasing data.
  it('is the broom for « Vider le cache du site et actualiser »', () => {
    expect(ACTION_ICON_NAMES['clear-site-cache']).toBe('cache-clear')
  })

  it('is never the bolt that stood for every command', () => {
    for (const [action, name] of Object.entries(ACTION_ICON_NAMES)) expect(name, action).not.toBe('bolt')
  })

  it('does not give one icon to more than a third of the commands (each action has a picture of its own)', () => {
    const counts = new Map<string, number>()
    for (const name of Object.values(ACTION_ICON_NAMES)) counts.set(name, (counts.get(name) ?? 0) + 1)
    expect(Math.max(...counts.values())).toBeLessThanOrEqual(Object.keys(ACTION_ICON_NAMES).length / 6)
  })
})
