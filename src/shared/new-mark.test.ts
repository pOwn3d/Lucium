import { describe, expect, it } from 'vitest'
import { newMarkRuns } from './new-mark'

describe('the version « Nouveau » is for', () => {
  it.each(['1.1.31', '1.1.32', '1.2.0', '2.0.0'])('is the one right after the mark was written, whatever its number: %s', (running) => {
    expect(newMarkRuns('1.1.31', running)).toBe(true)
  })

  it.each(['1.1.30', '1.1.33', '1.2.1', '1.3.0', '3.0.0', '', '1.1', '1.1.32-beta'])('is no other: %s', (running) => {
    expect(newMarkRuns('1.1.31', running)).toBe(false)
  })
})
