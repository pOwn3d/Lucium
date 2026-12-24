import { describe, expect, it } from 'vitest'
import { BUILTIN_BACKGROUND_IDS, builtinBackground, builtinVideoFile } from './builtin-backgrounds'
import { AA_TEXT, contrastRatio } from './contrast'
import { NAMED_COLORS } from './theme-colors'
import { THEME_VIDEOS, barFill, colorBackdropTone, framingOf, visibleVideos } from './theme-background'

describe('the background section of the theme panel', () => {
  // Written by hand: the board's defaults, not whatever the code gives today.
  it('starts a video with « Toujours lire » off and the framing in the centre', () => {
    const video = builtinBackground('lucium-village.mp4')!
    expect(video.playUnfocused ?? false).toBe(false)
    expect(framingOf(video)).toBe('center')
  })

  it('says the framing from the height, and none for one set by hand', () => {
    expect(framingOf({ position: { x: 20, y: 0 } })).toBe('top')
    expect(framingOf({ position: { x: 20, y: 100 } })).toBe('bottom')
    expect(framingOf({ position: { x: 20, y: 50 } })).toBe('center')
    expect(framingOf({ position: { x: 50, y: 30 } })).toBeNull()
  })

  it('files a background under its segment', () => {
    expect([barFill(undefined), barFill({ type: 'color' }), barFill({ type: 'image' }), barFill({ type: 'gif' }), barFill({ type: 'video' })]).toEqual(['none', 'color', 'image', 'image', 'video'])
  })

  it('draws twelve videos, then all of them, each once', () => {
    expect(visibleVideos(false, undefined)).toHaveLength(12)
    expect([...visibleVideos(true, undefined)].sort()).toEqual([...BUILTIN_BACKGROUND_IDS].sort())
  })

  it('keeps the chosen video in sight when it is further down the list', () => {
    const far = THEME_VIDEOS.at(-1)!
    const drawn = visibleVideos(false, builtinVideoFile(far))
    expect(drawn).toHaveLength(12)
    expect(drawn.at(-1)).toBe(far)
    expect(visibleVideos(false, builtinVideoFile(THEME_VIDEOS[0]!))).toEqual(THEME_VIDEOS.slice(0, 12))
  })

  it('writes letters that read over every named colour', () => {
    for (const { hex } of NAMED_COLORS) expect(contrastRatio(colorBackdropTone(hex) === 'light' ? '#ffffff' : '#14213d', hex), hex).toBeGreaterThanOrEqual(colorBackdropTone(hex) === 'light' ? 3 : AA_TEXT - 1)
    expect(colorBackdropTone('#101010')).toBe('light')
    expect(colorBackdropTone('#e5c24c')).toBe('dark')
  })
})
