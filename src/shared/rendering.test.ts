import { describe, expect, it } from 'vitest'
import { graphicsStateOf, restartArgs, restartWithoutExtensionsArgs, SOFTWARE_RESTART_SWITCH } from './rendering'

describe('what gpu_compositing says', () => {
  it('is software when the engine gave the card up or refuses it', () => {
    for (const value of ['disabled_software', 'disabled_off', 'disabled_off_ok', 'unavailable_software', 'unavailable_off']) expect(graphicsStateOf(value)).toBe('software')
  })

  it('is accelerated when it is enabled', () => {
    for (const value of ['enabled', 'enabled_on', 'enabled_force']) expect(graphicsStateOf(value)).toBe('accelerated')
  })

  it('says nothing of anything else, so that no notice comes from a value that is not understood', () => {
    for (const value of [undefined, null, '', 'software', 42]) expect(graphicsStateOf(value)).toBe('unknown')
  })
})

describe('the arguments of the restarted application', () => {
  it('keeps the switches and marks the restart once', () => {
    expect(restartArgs(['--user-data-dir=/tmp/p'])).toEqual(['--user-data-dir=/tmp/p', SOFTWARE_RESTART_SWITCH])
    expect(restartArgs([SOFTWARE_RESTART_SWITCH])).toEqual([SOFTWARE_RESTART_SWITCH])
  })

  it('does not open again a file handed as a file: address', () => {
    expect(restartArgs(['file:///home/jane/a.pdf'])).toEqual([SOFTWARE_RESTART_SWITCH])
  })

  it('does not open again the links and the windows the first launch asked for', () => {
    expect(restartArgs(['https://example.org/a', 'lucium://new-tab', '--private-window', '--new-window', '.'])).toEqual(['.', SOFTWARE_RESTART_SWITCH])
  })
})

describe('the arguments of a restart without extensions', () => {
  it('keeps the other arguments, adds --no-extensions once and does not mark a graphics restart', () => {
    expect(restartWithoutExtensionsArgs(['--user-data-dir=/tmp/p', SOFTWARE_RESTART_SWITCH, '--no-extensions', 'https://example.org/a', '--new-window'])).toEqual(['--user-data-dir=/tmp/p', '--no-extensions'])
  })

  it('a restart for the graphics card does not carry the session without extensions over', () => {
    expect(restartArgs(['--no-extensions', '--user-data-dir=/tmp/p'])).toEqual(['--user-data-dir=/tmp/p', SOFTWARE_RESTART_SWITCH])
  })
})
