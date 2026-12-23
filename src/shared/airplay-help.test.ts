// Lucium cannot send a video to AirPlay from a page (Chromium has no such route): the documents say so and name what works instead, the screen mirroring.

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const line = (file: string, word: string): string => readFileSync(file, 'utf8').split('\n').find((one) => one.includes(word)) ?? ''

describe('the help about AirPlay', () => {
  it.each([
    ['README.md', 'screen mirroring'],
    ['README.fr.md', 'recopie d’écran'],
    ['docs/limites-web.md', 'recopie d’écran']
  ])('%s names AirPlay with the %s', (file, mirroring) => {
    expect(line(file, 'AirPlay')).toContain(mirroring)
  })
})
