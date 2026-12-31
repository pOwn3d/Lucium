// Edit › Undo acts on the page on screen, not on a hidden tab that still says it has the keyboard (macOS, focused-contents.ts).

import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import { t } from '@shared/i18n'
import { createInitialState } from '@shared/sidebar'

const page = (undone: string[], name: string) => ({
  isFocused: () => true,
  isDestroyed: () => false,
  executeJavaScript: () => Promise.resolve(true),
  undo: () => void undone.push(name)
})
const electron = vi.hoisted(() => ({ first: null as unknown, window: null as unknown }))
vi.mock('electron', () => ({
  BrowserWindow: { getFocusedWindow: () => electron.window },
  BaseWindow: { getFocusedWindow: () => null, getAllWindows: () => [] },
  webContents: { getFocusedWebContents: () => electron.first },
  Menu: {},
  nativeImage: {},
  app: {},
  session: {}
}))
const { editMenu } = await import('./menu-bar-edit')

const platform = process.platform
beforeAll(() => void Object.defineProperty(process, 'platform', { value: 'darwin' }))
afterAll(() => void Object.defineProperty(process, 'platform', { value: platform }))

const chooseUndo = (): void => {
  const kit = { browser: {}, actions: { sessionStart: 0 }, state: () => createInitialState({ now: 0, newId: () => 'x' }), acc: () => undefined, onTab: {}, facts: {}, tabNow: undefined, report: () => () => undefined }
  const items = editMenu(kit as never).submenu as Array<{ label?: string; click?: () => void }>
  items.find((item) => item.label === t('menu.annuler'))!.click!()
}

it('undoes in the page on screen when a hidden tab says it is focused too', async () => {
  const undone: string[] = []
  electron.first = page(undone, 'hidden')
  const shown = page(undone, 'on screen')
  electron.window = { isDestroyed: () => false, webContents: { isFocused: () => false, isDestroyed: () => false }, contentView: { children: [{ webContents: shown, children: [] }] } }
  chooseUndo()
  await vi.waitFor(() => expect(undone).toEqual(['on screen']))
})

it('undoes nothing in a hidden tab when nothing on screen has the keyboard (a space without a tab)', async () => {
  const undone: string[] = []
  electron.first = page(undone, 'hidden')
  electron.window = { isDestroyed: () => false, webContents: { isFocused: () => false, isDestroyed: () => false }, contentView: { children: [] } }
  chooseUndo()
  await new Promise((resolve) => setTimeout(resolve, 0))
  expect(undone).toEqual([])
})
