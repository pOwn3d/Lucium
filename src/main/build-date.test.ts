// The day written into a build (electron.vite.config.ts), which « À propos » says on Windows and Linux.
import { describe, expect, it } from 'vitest'
import config from '../../electron.vite.config'
import { buildDate } from './shell/build-date'

describe('the day of the build', () => {
  const defined = (mode: string): unknown => (config as (env: { mode: string; command: 'build' }) => { main: { define: Record<string, string> } })({ mode, command: 'build' }).main.define['__LUCIUM_BUILD_DATE__']

  it('is written into a production build, and nowhere else', () => {
    expect(defined('production')).toBe(JSON.stringify(new Date().toISOString().slice(0, 10)))
    expect(defined('development')).toBe('""')
    expect(buildDate()).toBe('')
  })
})
