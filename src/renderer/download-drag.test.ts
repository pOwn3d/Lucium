// The row of a finished download can be dragged and sends its id, never its path; a row that is still coming cannot.
// The real popover in a DOM, its bridge recorded (no window).
// @vitest-environment happy-dom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DownloadInfo } from '@shared/model'
import { createInitialState } from '@shared/sidebar'

const holder = vi.hoisted(() => ({ snapshot: null as unknown, api: { dragDownload: vi.fn() } }))
vi.mock('./api', () => ({ api: () => holder.api, useSnapshot: () => holder.snapshot }))

import { DownloadsPanel } from './Panels'

const row = (id: string, state: DownloadInfo['state']): DownloadInfo => ({ id, filename: `${id}.pdf`, url: `https://x.example/${id}.pdf`, path: `/tmp/${id}.pdf`, state, receivedBytes: 1, totalBytes: 2, startedAt: 0 })

describe('dragging a row of the downloads', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    document.body.innerHTML = ''
  })

  it('is offered by the finished rows only, and asks for the file by its id', async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    holder.snapshot = { state: createInitialState({ now: 1, newId: () => 'id' }), downloads: [row('done', 'completed'), row('coming', 'progressing'), row('stopped', 'interrupted')] }
    const host = document.body.appendChild(document.createElement('div'))
    const root = createRoot(host)
    await act(async () => root.render(createElement(DownloadsPanel)))
    const rows = [...host.querySelectorAll<HTMLElement>('li.dlpop-row')]
    expect(rows.map((li) => [li.className.split(' ')[1], li.getAttribute('draggable')])).toEqual(expect.arrayContaining([['completed', 'true'], ['progressing', 'false'], ['interrupted', 'false']]))
    const drag = new Event('dragstart', { bubbles: true, cancelable: true })
    await act(async () => void host.querySelector('li.completed')!.dispatchEvent(drag))
    // The page's own drag is refused: it would carry text, not the file.
    expect(drag.defaultPrevented).toBe(true)
    expect(holder.api.dragDownload.mock.calls).toEqual([['done']])
    await act(async () => root.unmount())
  })
})
