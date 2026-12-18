// The speed of the video behind a space: what is kept of it in the state, what the video element is told, and the slider of the Fond panel.

import { createElement } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import type { Space } from '@shared/model'
import { cleanSpaceBackground, type SpaceBackground } from '@shared/space-media'

vi.mock('./api', () => ({ api: () => ({ dispatch: () => Promise.resolve() }), useSnapshot: () => null }))

import { BackgroundVideo } from './Sidebar'
import { SpaceMediaPanel } from './SpaceMediaPanel'
import { elementsOf } from './render.test-support'

beforeEach(() => setLanguage('fr'))

const video: SpaceBackground = { type: 'video', value: 'v.mp4' }

describe('the speed kept for a space', () => {
  const speedOf = (speed: unknown, background: SpaceBackground = video) => cleanSpaceBackground({ ...background, speed })?.speed

  it('keeps a speed of the slider, brought to its step', () => {
    expect([speedOf(0.25), speedOf(1.5), speedOf(2), speedOf(1.3)]).toEqual([0.25, 1.5, 2, 1.25])
  })

  it('drops the normal speed, a value out of the range or not a number, and a speed on a picture', () => {
    expect([speedOf(1), speedOf(0), speedOf(0.2), speedOf(2.25), speedOf('2'), speedOf(Number.NaN)]).toEqual(Array(6).fill(undefined))
    expect(speedOf(2, { type: 'image', value: 'p.png' })).toBeUndefined()
  })
})

describe('the video element', () => {
  const attached = (choice: SpaceBackground) => {
    const element = elementsOf(createElement(BackgroundVideo, { src: 'blob:fond', choice, forceReduceMotion: false })).find((el) => el.type === 'video')!
    const node = { playbackRate: 1.75, defaultPlaybackRate: 1.75 }
    ;(element.props['ref'] as (node: unknown) => void)(node)
    return node
  }

  it('plays at the speed of the space, also after another file is loaded', () => {
    expect(attached({ ...video, speed: 0.5 })).toEqual({ playbackRate: 0.5, defaultPlaybackRate: 0.5 })
  })

  it('comes back to the normal speed for a space that chose none', () => {
    expect(attached(video)).toEqual({ playbackRate: 1, defaultPlaybackRate: 1 })
  })
})

describe('the slider of the Fond panel', () => {
  const sliderOf = (background: SpaceBackground) => {
    const written: SpaceBackground[] = []
    const space = { id: 's', background } as Space
    const elements = elementsOf(createElement(SpaceMediaPanel, { space, onMediaChange: () => undefined, onBackgroundChange: (next: SpaceBackground) => void written.push(next) }))
    return { slider: elements.find((el) => el.type === 'input' && el.props['type'] === 'range'), written }
  }

  it('goes from 0,25× to 2× by 0,25, at 1× by default, and says where it stands', () => {
    const { slider } = sliderOf(video)
    expect(slider!.props).toMatchObject({ min: 0.25, max: 2, step: 0.25, value: 1, 'aria-label': t('space-media.video-speed', { rate: '1×' }) })
    expect(sliderOf({ ...video, speed: 1.25 }).slider!.props['aria-label']).toBe(t('space-media.video-speed', { rate: '1,25×' }))
  })

  it('writes the speed chosen with the rest of the background', () => {
    const { slider, written } = sliderOf({ ...video, veil: 60 })
    ;(slider!.props['onChange'] as (event: unknown) => void)({ target: { value: '1.75' } })
    expect(written).toEqual([{ ...video, veil: 60, speed: 1.75 }])
  })

  it('is not there for a picture', () => {
    expect(sliderOf({ type: 'image', value: 'p.png' }).slider).toBeUndefined()
  })
})
