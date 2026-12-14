// @vitest-environment happy-dom
// The two preloads that hear a `submit` share the page's event: the form guard and the password bridge. A refused send must not end in an offer to
// save the password, whichever of the two the session registered first (the order changes when a setting is switched off and on again).

import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { PASSWORD_BRIDGE } from '../shared/passwords'

const ipcRenderer = { sendSync: vi.fn(), send: vi.fn() }
vi.mock('electron', () => ({ ipcRenderer }))
// A test cannot make a trusted event: the browser's side of that rule is `mayReportSubmit`, tested in shared/passwords.test.ts.
vi.mock('../shared/passwords', async (original) => ({ ...(await original<typeof import('../shared/passwords')>()), mayReportSubmit: () => true }))

type Preload = 'form-guard' | 'password-bridge'
const removals: (() => void)[] = []

/** Loads the preloads one after the other, as a session does, and remembers how to take their listeners away. */
async function load(order: Preload[]): Promise<void> {
  vi.resetModules()
  const spies = [window, document].map((target) => ({ target: target as EventTarget, spy: vi.spyOn(target, 'addEventListener') }))
  for (const preload of order) await import(`./${preload}.ts`)
  for (const { target, spy } of spies) {
    for (const [name, listener, options] of spy.mock.calls) removals.push(() => target.removeEventListener(name, listener, options))
    spy.mockRestore()
  }
}

// happy-dom lays nothing out: the bridge reads a field with no size as one the person cannot use.
beforeAll(() => {
  vi.spyOn(HTMLInputElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 100, height: 20, right: 100, bottom: 20 } as DOMRect)
  ;(HTMLInputElement.prototype as unknown as { checkVisibility: () => boolean }).checkVisibility = () => true
})

/** A login form sent by a click, to an `http:` address. */
function send(): void {
  document.body.innerHTML = '<form method="post" action="http://shop.example.com/in"><input type="text" name="u" autocomplete="username" value="me"><input type="password" name="p" value="hunter2"><button>Go</button></form>'
  document.querySelector('form')!.addEventListener('submit', (event) => event.preventDefault())
  document.querySelector('button')!.click()
}

afterEach(() => {
  for (const remove of removals.splice(0)) remove()
  ipcRenderer.send.mockReset()
  ipcRenderer.sendSync.mockReset()
})

describe.each<Preload[]>([['form-guard', 'password-bridge'], ['password-bridge', 'form-guard']])('the form guard and the password bridge, %s registered first', (...order) => {
  it('offers nothing to save for a send the person refused', async () => {
    await load(order)
    ipcRenderer.sendSync.mockReturnValue(false)
    send()
    expect(ipcRenderer.sendSync).toHaveBeenCalledTimes(1)
    expect(ipcRenderer.send).not.toHaveBeenCalled()
  })

  it('still offers to save a send the person accepted', async () => {
    await load(order)
    ipcRenderer.sendSync.mockReturnValue(true)
    send()
    expect(ipcRenderer.sendSync).toHaveBeenCalledTimes(1)
    expect(ipcRenderer.send.mock.calls).toEqual([[PASSWORD_BRIDGE.submitted, { username: 'me', password: 'hunter2' }]])
  })
})
