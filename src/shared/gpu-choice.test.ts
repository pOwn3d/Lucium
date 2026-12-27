import { describe, expect, it } from 'vitest'
import { cleanGpuChoice, gpuChoiceOffered } from './gpu-choice'
import { defaultSettings } from './model'
import { settingShown } from './settings-platform'
import { clampSettings } from './sidebar-state'

describe('the choice of the graphics card', () => {
  it('is automatic in a new profile', () => {
    expect(defaultSettings().gpuChoice).toBe('auto')
  })

  it('keeps a choice, and takes anything else for automatic', () => {
    expect(cleanGpuChoice('low-power')).toBe('low-power')
    expect(cleanGpuChoice('high-performance')).toBe('high-performance')
    for (const value of [undefined, null, true, '', 'force_low_power_gpu']) expect(cleanGpuChoice(value)).toBe('auto')
    expect(clampSettings({ ...defaultSettings(), gpuChoice: 'nope' as never }).gpuChoice).toBe('auto')
  })

  it('has a row only where the engine can act on it', () => {
    expect(settingShown('gpuChoice', 'darwin')).toBe(true)
    expect(settingShown('gpuChoice', 'win32')).toBe(true)
    expect(settingShown('gpuChoice', 'linux')).toBe(false)
    expect(gpuChoiceOffered('darwin', 'arm64')).toBe(false)
    expect(gpuChoiceOffered('darwin', 'x64')).toBe(true)
    expect(gpuChoiceOffered('win32', 'arm64')).toBe(true)
  })
})
