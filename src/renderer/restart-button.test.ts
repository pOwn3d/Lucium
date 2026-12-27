// @vitest-environment happy-dom
// « Relancer Lucium » of Outils et extensions asks the main process, and nothing else.

import { createElement } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { defaultSettings } from '@shared/model'
import { click, mount } from './dom.test-support'

const bridge = vi.hoisted(() => ({ restartForGraphics: vi.fn() }))
vi.mock('./api', () => ({ api: () => bridge, useSnapshot: () => null }))

import { WebToolsSettings } from './WebToolsSettings'

describe('the button of the restart', () => {
  it('asks for it once per click', async () => {
    const mounted = mount(createElement(WebToolsSettings, { snapshot: { platform: 'win32', engine: { arch: 'x64' }, graphicsRestartPending: true, state: { settings: defaultSettings() } } as never, update: () => undefined }))
    await click(mounted.container.querySelector<HTMLButtonElement>('button[data-action="restart"]')!)
    expect(bridge.restartForGraphics).toHaveBeenCalledTimes(1)
    mounted.unmount()
  })
})
