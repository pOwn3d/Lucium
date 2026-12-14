// The registry of chrome.userScripts (user-scripts.ts): nothing without the person's switch, no page the extension has no permission for, and every message of a user
// script judged again. Each guard below is one a mutation of the registry makes fail.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { accessOf, type ExtensionAccess } from '@shared/extension-access'
import { USER_SCRIPT_LIMITS } from '@shared/extension-user-scripts'
import { USER_CALL_MAX, type UserScriptPlan } from '@shared/user-scripts-wire'
import { ExtensionUserScripts, type UserDocument, type UserScriptsHost, type UserTab } from './user-scripts'

const EXT = 'a'.repeat(32)
const OTHER = 'b'.repeat(32)
const PAGE = 'https://www.example.com/page'
const MANIFEST = { manifest_version: 3, permissions: ['userScripts'], host_permissions: ['*://*.example.com/*'] }

function world() {
  const kept = new Map<string, string>()
  const told: Array<{ event: string; args: unknown[] }> = []
  const pushed: unknown[][] = []
  const ran: Array<[unknown, string]> = []
  const state = { version: '1', access: accessOf(MANIFEST) as ExtensionAccess | undefined, lent: false, tabUrl: PAGE, attached: 0 }
  const document = (over: Partial<UserDocument> = {}): UserDocument => ({ contentsId: 7, profileId: 'default', url: PAGE, push: (...args) => void pushed.push(args), ...over })
  const host: UserScriptsHost = {
    access: (_profile, id) => (id === EXT || id === OTHER ? state.access : undefined),
    version: () => state.version,
    readFile: (_profile, _id, path) => {
      if (path !== 'a.js') throw new Error('ENOENT')
      return 'from the file'
    },
    tellWorker: async (_profile, _id, event, args) => void told.push({ event, args }),
    tab: (profile, tabNumber): UserTab | undefined =>
      profile === 'default' && tabNumber === 7
        ? {
            ...document({ url: state.tabUrl }),
            run: async (where, code) => {
              if (code === 'location.origin') return new URL(state.tabUrl).origin
              ran.push([where, code])
              return 42
            },
            attach: async () => void state.attached++
          }
        : undefined,
    lent: () => state.lent,
    store: {
      read: (profile, id) => JSON.parse(kept.get(`${profile}.${id}`) ?? 'null') as unknown,
      write: (profile, id, value) => void (value === null ? kept.delete(`${profile}.${id}`) : kept.set(`${profile}.${id}`, JSON.stringify(value)))
    },
    warn: vi.fn()
  }
  const make = (): ExtensionUserScripts => {
    const scripts = new ExtensionUserScripts(host)
    scripts.configure({ default: [EXT] })
    return scripts
  }
  return { host, kept, told, pushed, ran, state, document, make, scripts: make() }
}

const SCRIPT = { id: 's', matches: ['<all_urls>'], js: [{ code: 'run()' }] }
let w: ReturnType<typeof world>
beforeEach(() => {
  w = world()
})
const call = (method: string, ...args: unknown[]): Promise<unknown> => w.scripts.call('default', EXT, method, args, 'worker:1')
const worldOf = (plan: UserScriptPlan | null): number => plan!.scripts[0]!.world as number

describe('the switch', () => {
  it('off, nothing of the API answers and no document gets a script', async () => {
    await call('register', [SCRIPT])
    expect(w.scripts.plan(w.document())).not.toBeNull()
    w.scripts.configure({})
    await expect(call('getScripts')).rejects.toThrow('not allowed')
    await expect(call('register', [SCRIPT])).rejects.toThrow('not allowed')
    await expect(call('execute', { target: { tabId: 7 }, js: [{ code: '1' }] })).rejects.toThrow('not allowed')
    expect(w.scripts.plan(w.document())).toBeNull()
  })

  it('switched off forgets what was registered, on disk too', async () => {
    await call('register', [SCRIPT])
    expect(w.kept.size).toBe(1)
    expect(w.scripts.configure({})).toEqual([{ profileId: 'default', extensionId: EXT, allowed: false }])
    expect(w.kept.size).toBe(0)
    w.scripts.configure({ default: [EXT] })
    await expect(call('getScripts')).resolves.toEqual([])
  })

  it('is for one profile: the same extension has nothing in another', async () => {
    await call('register', [SCRIPT])
    expect(w.scripts.plan(w.document({ profileId: 'work' }))).toBeNull()
    await expect(w.scripts.call('work', EXT, 'getScripts', [], 'worker:1')).rejects.toThrow('not allowed')
  })

  it('is not enough for an extension that is not loaded, or that does not declare the permission', async () => {
    await call('register', [SCRIPT])
    w.state.access = accessOf({ ...MANIFEST, permissions: [] })
    expect(w.scripts.plan(w.document())).toBeNull()
    w.state.access = undefined
    expect(w.scripts.plan(w.document())).toBeNull()
    await expect(call('getScripts')).rejects.toThrow('not allowed')
  })

  it('answers no call of an extension that is loaded without the permission', async () => {
    w.state.access = accessOf({ ...MANIFEST, permissions: [] })
    await expect(call('getScripts')).rejects.toThrow('not allowed')
    await expect(call('register', [SCRIPT])).rejects.toThrow('not allowed')
  })
})

describe('the registry', () => {
  it('gives a document its scripts, in their world and at their moment, files read at registration', async () => {
    await call('register', [{ ...SCRIPT, runAt: 'document_start', js: [{ file: 'a.js' }] }, { id: 'm', matches: ['<all_urls>'], world: 'MAIN', js: [{ code: 'page()' }] }])
    const plan = w.scripts.plan(w.document())!
    expect(plan.scripts).toEqual([
      { id: 's', world: expect.any(Number), runAt: 'document_start', sources: ['from the file'] },
      { id: 'm', world: 'MAIN', runAt: 'document_idle', sources: ['page()'] }
    ])
    expect(plan.worlds).toEqual([{ world: plan.scripts[0]!.world, extensionId: EXT, messaging: false }])
  })

  it('gives nothing to a page the extension has no permission for', async () => {
    await call('register', [SCRIPT])
    expect(w.scripts.plan(w.document({ url: 'https://bank.test/' }))).toBeNull()
    expect(w.scripts.plan(w.document({ url: 'lucium-ui://extensions/' }))).toBeNull()
  })

  it('keeps nothing of a list one script of which is refused', async () => {
    await expect(call('register', [SCRIPT, { ...SCRIPT, id: 't', js: [{ file: 'missing.js' }] }])).rejects.toThrow("Could not load file: 'missing.js'.")
    await expect(call('getScripts')).resolves.toEqual([])
  })

  it('refuses a second script of the same id, an update of one that is not there, and more code than the quota', async () => {
    await call('register', [SCRIPT])
    await expect(call('register', [SCRIPT])).rejects.toThrow("Duplicate script ID 's'")
    await expect(call('update', [{ id: 'no', js: [{ code: '1' }] }])).rejects.toThrow('Nonexistent')
    await expect(call('unregister', { ids: ['no'] })).rejects.toThrow('Nonexistent')
    await expect(call('register', [{ ...SCRIPT, id: 'big', js: [{ code: 'x'.repeat(USER_SCRIPT_LIMITS.code) }] }])).rejects.toThrow('quota')
  })

  it('is found again at the next run, and not by the next version of the extension', async () => {
    await call('register', [SCRIPT])
    await call('configureWorld', { messaging: true })
    const again = w.make()
    expect(again.plan(w.document())!.worlds[0]!.messaging).toBe(true)
    w.state.version = '2'
    expect(w.make().plan(w.document())).toBeNull()
    expect(w.kept.size).toBe(0)
  })

  it('leaves out a kept script that cannot be read, and says so', () => {
    w.host.store.write('default', EXT, { version: '1', scripts: [{ script: { id: 's' }, code: [] }] })
    expect(w.make().plan(w.document())).toBeNull()
    expect(w.host.warn).toHaveBeenCalledWith(expect.stringContaining('cannot be read'))
  })
})

describe('execute', () => {
  const run = (over: Record<string, unknown> = {}) => call('execute', { target: { tabId: 7 }, js: [{ code: 'x()' }], ...over })

  it('runs in a tab of the profile the extension has access to', async () => {
    await expect(run()).resolves.toEqual([{ frameId: 0, documentId: '', result: 42 }])
    expect(w.ran).toEqual([[expect.any(Number), 'x()']])
  })

  it('is refused on a page without permission, in an unknown tab, and in another frame than the top one', async () => {
    w.state.tabUrl = 'https://bank.test/'
    await expect(run()).rejects.toThrow('Cannot access')
    // A tab lent with a click is access, as for chrome.scripting.
    w.state.lent = true
    await expect(run()).resolves.toHaveLength(1)
    w.state.tabUrl = 'https://accounts.google.com/'
    await expect(run()).rejects.toThrow('Cannot access')
    await expect(run({ target: { tabId: 8 } })).rejects.toThrow('No tab with id')
    await expect(run({ target: { tabId: 7, frameIds: [3] } })).rejects.toThrow('top frame')
    expect(w.ran).toHaveLength(1)
  })
})

describe('the messages of a user script', () => {
  async function speaking(): Promise<number> {
    await call('configureWorld', { messaging: true })
    await call('register', [SCRIPT])
    return worldOf(w.scripts.plan(w.document()))
  }
  const send = (where: unknown, document = w.document(), op = 'message', text = JSON.stringify({ message: 'hi' })) => w.scripts.pageCall(document, where, op, text)
  const NONE = 'Receiving end does not exist'

  it('reach the worker with the sender the browser knows, and bring back its answer', async () => {
    const where = await speaking()
    const answer = send(where)
    await vi.waitFor(() => expect(w.told).toHaveLength(1))
    const [id, ask] = w.told[0]!.args as [string, { sender: Record<string, unknown>; message: unknown }]
    expect(ask).toMatchObject({ message: 'hi', sender: { id: EXT, url: PAGE, origin: 'https://www.example.com', frameId: 0 } })
    await call('answer', id, { ok: true, value: 'yes' })
    expect(JSON.parse(await answer)).toEqual({ ok: true, value: 'yes' })
  })

  it('are refused unless the world was given its messages', async () => {
    await call('register', [SCRIPT])
    await expect(send(worldOf(w.scripts.plan(w.document())))).resolves.toContain(NONE)
    expect(w.told).toEqual([])
  })

  it('are refused from a page where the script does not run, from a world nobody was given and once the switch is off', async () => {
    const where = await speaking()
    await expect(send(where, w.document({ url: 'https://bank.test/' }))).resolves.toContain(NONE)
    await expect(send(where + 1)).resolves.toContain(NONE)
    await expect(send(0)).resolves.toContain(NONE)
    await expect(send(where, w.document(), 'eval')).resolves.toContain(NONE)
    await expect(send(where, w.document(), 'message', 'x'.repeat(USER_CALL_MAX + 1))).resolves.toContain('too long')
    w.scripts.configure({})
    await expect(send(where)).resolves.toContain(NONE)
    expect(w.told).toEqual([])
  })

  it('open a port that carries both ways, closed with its document', async () => {
    const where = await speaking()
    await send(where, w.document(), 'connect', JSON.stringify({ port: 1, name: 'p' }))
    await send(where, w.document(), 'post', JSON.stringify({ port: 1, message: 'a' }))
    await vi.waitFor(() => expect(w.told.map((t) => t.event)).toEqual(['connect', 'post']))
    const id = w.told[0]!.args[0] as string
    await call('portPost', id, 'b')
    expect(w.pushed).toEqual([[where, 1, 'message', JSON.stringify({ message: 'b' })]])
    // Another extension does not write on the port.
    w.scripts.configure({ default: [EXT, OTHER] })
    await w.scripts.call('default', OTHER, 'portPost', [id, 'z'], 'worker:2')
    expect(w.pushed).toHaveLength(1)
    w.scripts.documentGone(7)
    await vi.waitFor(() => expect(w.told.at(-1)!.event).toBe('disconnect'))
    await call('portPost', id, 'c')
    expect(w.pushed).toHaveLength(1)
  })

  it('end the port of a script when its worker cannot be told, and say so', async () => {
    const where = await speaking()
    w.host.tellWorker = async () => {
      throw new Error('the worker did not start')
    }
    await send(where, w.document(), 'connect', JSON.stringify({ port: 1 }))
    await vi.waitFor(() => expect(w.pushed).toEqual([[where, 1, 'disconnect', '']]))
    expect(w.host.warn).toHaveBeenCalledWith(expect.stringContaining('could not be told'), 'the worker did not start')
  })
})
