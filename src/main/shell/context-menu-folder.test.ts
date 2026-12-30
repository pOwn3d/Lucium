// « Renommer » of a folder runs a script in the interface window, the one that holds `window.lucium`. The id of the folder can come from a space
// file somebody else wrote (Fichier › Importer et exporter › Importer un espace…): whatever it holds, it stays a value inside that script and never becomes code.

import { createContext, runInContext } from 'node:vm'
import { describe, expect, it, vi } from 'vitest'
import { createInitialState, reduce, type Ctx } from '@shared/sidebar'
import { t } from '@shared/i18n'

vi.mock('electron', () => {
  const inert = (prop: string | symbol): boolean => typeof prop === 'symbol' || prop === 'then' || prop === '__esModule'
  const stub: unknown = new Proxy(function () {}, { get: (_t, prop) => (inert(prop) ? undefined : stub), apply: () => stub })
  const target: Record<string, unknown> = { nativeImage: { createFromBuffer: () => ({ isEmpty: () => false, setTemplateImage: () => undefined }) } }
  return new Proxy(target, { get: (t, prop: string) => (prop in t ? t[prop] : inert(prop) ? undefined : stub) })
})

import { folderMenuItems } from './context-menu-folder'

type Item = { label?: string; click?: () => void; submenu?: Item[] }
const flat = (items: Item[]): Item[] => items.flatMap((item) => [item, ...flat(item.submenu ?? [])])

/** The script « Renommer » sends for a folder whose id is `id`. */
function renameScript(id: string): string {
  let n = 0
  const ctx: Ctx = { now: 1, newId: () => `id${++n}` }
  const opened = createInitialState(ctx)
  const made = reduce(opened, { type: 'folder/create', name: 'Dossier' }, ctx)
  const state = { ...made, folders: made.folders.map((f) => ({ ...f, id })) }
  const executeJavaScript = vi.fn(async (_script: string) => undefined)
  const browser = { isPrivate: () => false, dispatch: () => undefined } as never
  const items = folderMenuItems({ kind: 'folder', id }, browser, { get: () => state } as never, { webContents: { executeJavaScript } } as never, {} as never)
  flat(items as Item[]).find((item) => item.label === t('ctx.renommer'))!.click!()
  return executeJavaScript.mock.calls[0]![0]
}

/** Runs the script in a page of its own: what it looked for, whether it double clicked, and whether anything else ran. */
function runInPage(script: string) {
  const dispatchEvent = vi.fn()
  const querySelector = vi.fn((_selector: string) => ({ dispatchEvent }))
  const page = createContext({ document: { querySelector }, MouseEvent: class {} }) as { injected?: unknown }
  runInContext(script, page)
  return { querySelector, dispatchEvent, injected: page.injected }
}

describe('the rename entry of a folder', () => {
  it.each(['abc-123', `x'),globalThis.injected=true;//`, `y"'\\`])('double clicks the row of the folder %s and runs nothing else', (id) => {
    const ran = runInPage(renameScript(id))
    expect(ran.injected).toBeUndefined()
    expect(ran.querySelector).toHaveBeenCalledExactlyOnceWith(`.folder-title[data-id=${JSON.stringify(id)}]`)
    expect(ran.dispatchEvent).toHaveBeenCalledOnce()
  })
})
