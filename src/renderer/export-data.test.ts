// @vitest-environment happy-dom
// Settings › Exporter les données, mounted and used as the user uses it. What is checked is what the main process is sent: a sealed export carries the phrase
// AND the confirmation typed in the second field (the main process revalidates it), a mismatch sends nothing, and the plain export asks for no confirmation.
// Phrases are synthetic.

import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ExportReply, ExportRequest, LuciumApi } from '@shared/ipc'
import { t } from '@shared/i18n'
import { ExportData } from './ExportData'
import { button, click, mount, type, type Mounted } from './dom.test-support'

const PHRASE = 'synthetic phrase one'

let exportData: ReturnType<typeof vi.fn<(request?: ExportRequest) => Promise<ExportReply>>>
let mounted: Mounted | null = null

const fields = (container: Element): HTMLInputElement[] => [...container.querySelectorAll<HTMLInputElement>('input[type="password"]')]

async function sealedPanel(): Promise<Element> {
  mounted = mount(createElement(ExportData))
  const box = mounted.container.querySelector<HTMLInputElement>('input[type="checkbox"]')!
  await click(box)
  return mounted.container
}

beforeEach(() => {
  exportData = vi.fn(async () => ({ ok: true, path: '/tmp/x.json', encrypted: true }) as ExportReply)
  ;(window as unknown as { lucium: Partial<LuciumApi> }).lucium = { exportData }
})

afterEach(() => {
  mounted?.unmount()
  mounted = null
})

describe('exporting the data', () => {
  it('sends the phrase with its confirmation when both fields agree, and empties the fields after', async () => {
    const container = await sealedPanel()
    const [phrase, again] = fields(container)
    type(phrase!, PHRASE)
    type(again!, PHRASE)
    await click(button(container, t('ipc.exporter-les-donnees')))
    expect(exportData).toHaveBeenCalledTimes(1)
    expect(exportData).toHaveBeenCalledWith({ passphrase: PHRASE, confirmation: PHRASE })
    expect(fields(container).every((field) => field.value === '')).toBe(true)
  })

  it('sends nothing when the confirmation differs, and says so in an alert', async () => {
    const container = await sealedPanel()
    const [phrase, again] = fields(container)
    type(phrase!, PHRASE)
    type(again!, 'synthetic phrase tow')
    await click(button(container, t('ipc.exporter-les-donnees')))
    expect(exportData).not.toHaveBeenCalled()
    expect(container.querySelector('[role="alert"]')?.textContent).toBe(t('passwords-panel.les-deux-phrases-ne-sont-pas-identiques'))
  })

  it('asks for no confirmation for the plain export', async () => {
    mounted = mount(createElement(ExportData))
    await click(button(mounted.container, t('ipc.exporter-les-donnees')))
    expect(exportData).toHaveBeenCalledWith(undefined)
  })
})
