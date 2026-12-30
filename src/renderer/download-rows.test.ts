// @vitest-environment happy-dom
// The rows of the downloads popover (design of the refonte, T19): one button for each state, its main action; the rest is in the menu of the row.

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DownloadInfo } from '@shared/model'
import { setLanguage } from '@shared/i18n'
import { createInitialState } from '@shared/sidebar'
import { click, mount, type Mounted } from './dom.test-support'

const holder = vi.hoisted(() => ({ snapshot: null as unknown, asked: [] as Array<[string, string]> }))
vi.mock('./api', () => ({
  api: () => ({ downloadAction: (id: string, command: string) => void holder.asked.push([id, command]), closeOverlay: () => undefined }),
  useSnapshot: () => holder.snapshot
}))

import { DownloadsPanel } from './Panels'

let mounted: Mounted | null = null
const row = (id: string, patch: Partial<DownloadInfo>): DownloadInfo => ({ id, filename: `${id}.pdf`, url: `https://exemple.fr/${id}.pdf`, path: `/tmp/${id}.pdf`, state: 'progressing', receivedBytes: 1000, totalBytes: 2000, startedAt: 0, ...patch })
const ROWS = [row('coming', {}), row('waiting', { paused: true }), row('done', { state: 'completed' }), row('broken', { state: 'interrupted' }), row('again', { state: 'interrupted', resumable: true, retryable: true }), row('lost', { state: 'interrupted', retryable: true }), row('made', { state: 'interrupted', retryable: false })]

function panel(downloadPause: boolean) {
  const base = createInitialState({ now: 0, newId: () => 'x' })
  holder.snapshot = { state: { ...base, settings: { ...base.settings, downloadPause } }, downloads: ROWS, runtime: { tabs: {} } }
  mounted = mount(createElement(DownloadsPanel))
  return mounted.container
}
const actions = (container: HTMLElement, id: string): string[] =>
  [...[...container.querySelectorAll<HTMLElement>('.dlpop-row')].find((li) => li.textContent!.includes(`${id}.pdf`))!.querySelectorAll<HTMLButtonElement>('.dlpop-button')].map((button) => button.dataset['action']!)

beforeEach(() => {
  setLanguage('fr')
  holder.asked.length = 0
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

describe('the button of a row', () => {
  it('is the main action of its state, alone', () => {
    const container = panel(false)
    // Without the pause setting a paused or resumable row is shown as a plain one (shownDownload).
    expect(['coming', 'waiting', 'done', 'broken', 'again'].map((id) => actions(container, id))).toEqual([['cancel'], ['cancel'], ['reveal'], ['clear'], ['retry']])
  })

  it('asks again for a file that was cut, whatever the setting, and says when only its page can', async () => {
    for (const pause of [true, false]) {
      const container = panel(pause)
      expect([actions(container, 'lost'), actions(container, 'made')]).toEqual([['retry'], ['clear']])
      expect(container.textContent).toContain('à relancer depuis sa page')
      if (pause) mounted!.unmount()
    }
    await click(mounted!.container.querySelector<HTMLButtonElement>('.dlpop-button[data-action="retry"]')!)
    expect(holder.asked).toEqual([['again', 'retry']])
  })

  it('with the pause setting resumes what waits, and keeps the pause button beside the cancel of a file that is coming', () => {
    const container = panel(true)
    expect(['coming', 'waiting', 'done', 'broken', 'again'].map((id) => actions(container, id))).toEqual([['pause', 'cancel'], ['resume'], ['reveal'], ['clear'], ['resume']])
  })

  it('asks for the action it names', async () => {
    const container = panel(true)
    for (const action of ['reveal', 'resume']) await click(container.querySelector<HTMLButtonElement>(`.dlpop-button[data-action="${action}"]`)!)
    expect(holder.asked.map(([, command]) => command)).toEqual(['reveal', 'resume'])
  })
})

describe('the name of a finished file', () => {
  const name = (container: HTMLElement, id: string): HTMLElement => [...container.querySelectorAll<HTMLElement>('.dlpop-name')].find((el) => el.textContent === `${id}.pdf`)!
  const fire = (target: HTMLElement, event: Event): void => act(() => void target.dispatchEvent(event))

  it('opens it on one click, once for a double click, on Enter or Space, and when a screen reader presses it', () => {
    const container = panel(false)
    const done = name(container, 'done')
    expect([done.getAttribute('role'), done.tabIndex]).toEqual(['button', 0])
    fire(done, new MouseEvent('click', { bubbles: true, detail: 1 }))
    fire(done, new MouseEvent('click', { bubbles: true, detail: 2 }))
    expect(holder.asked).toEqual([['done', 'open']])
    fire(done, new MouseEvent('dblclick', { bubbles: true, detail: 2 }))
    fire(done, new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    fire(done, new MouseEvent('click', { bubbles: true, detail: 0 }))
    fire(done, new KeyboardEvent('keydown', { key: ' ', bubbles: true }))
    fire(done, new KeyboardEvent('keydown', { key: ' ', repeat: true, bubbles: true }))
    expect(holder.asked).toEqual([['done', 'open'], ['done', 'open'], ['done', 'open'], ['done', 'open']])
  })

  it('does nothing on a file that is not there yet', () => {
    const container = panel(false)
    const coming = name(container, 'coming')
    expect(coming.getAttribute('role')).toBeNull()
    fire(coming, new MouseEvent('dblclick', { bubbles: true }))
    fire(coming, new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    expect(holder.asked).toEqual([])
  })
})
