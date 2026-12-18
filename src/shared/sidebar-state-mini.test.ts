import { describe, expect, it } from 'vitest'
import { defaultSettings } from './model-defaults'
import { clampSettings } from './sidebar-state'

describe('the sites in a mini window, as the settings are saved and read again', () => {
  it('are none by default', () => expect(defaultSettings().miniWindowSites).toEqual([]))

  it('lose what is not a host name', () => {
    expect(clampSettings({ ...defaultSettings(), miniWindowSites: ['zoom.us', 'x y', '<script>'] }).miniWindowSites).toEqual(['zoom.us'])
  })
})
