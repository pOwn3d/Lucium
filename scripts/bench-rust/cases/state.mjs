// What a change of the state costs the main process, and the ranking of the command bar (renderer). All of it works on the JavaScript
// objects of the state: a Rust version would first need them serialized across the boundary, which `stringify` alone already is.
//   usual : 40 tabs, 100 bookmarks, 100 archived tabs        heavy : 300 tabs, 5000 bookmarks, 500 archived, 500 read later
import { address, digest, random, timed, warm, words } from '../lib/common.mjs'

export const variants = ['js']
export const sizes = ['usual', 'heavy']

export async function stateOf(size) {
  const { createInitialState } = await import('../../../src/shared/sidebar-state.ts')
  const rng = random(23)
  let id = 0
  const next = () => `id${(id++).toString(36)}`
  const state = createInitialState({ newId: next, now: 1_700_000_000_000 })
  const [tabs, bookmarks, archive, later] = size === 'usual' ? [40, 100, 100, 30] : [300, 5000, 500, 500]
  const space = state.spaces[0].id
  // An icon kept in the state is a data address: 3 KB is a usual PNG of 32 pixels.
  const icon = () => `data:image/png;base64,${Buffer.from(Array.from({ length: 2300 }, () => Math.floor(rng() * 256))).toString('base64')}`
  const page = (i) => ({ url: address(rng, i), title: words(rng, 7) })
  state.tabs = Array.from({ length: tabs }, (_, i) => ({ id: next(), spaceId: space, ...page(i), faviconUrl: icon(), pinned: i % 5 === 0, createdAt: 1_700_000_000_000 + i, lastActiveAt: 1_700_000_000_000 + i * 7 }))
  state.bookmarks = Array.from({ length: bookmarks }, (_, i) => ({ id: next(), ...page(i), tags: [words(rng, 1)], addedAt: 1_700_000_000_000 + i }))
  state.archive = Array.from({ length: archive }, (_, i) => ({ id: next(), spaceId: space, ...page(i), archivedAt: 1_700_000_000_000 + i }))
  state.readLater = Array.from({ length: later }, (_, i) => ({ id: next(), ...page(i), savedAt: 1_700_000_000_000 + i }))
  return state
}

export async function run({ size }) {
  const lib = await import('../../../src/shared/sidebar-state.ts')
  const { reduce } = await import('../../../src/shared/sidebar.ts')
  const { rankCandidates } = await import('../../../src/shared/command-bar.ts')
  const { trackedViewOf } = await import('../../../src/main/sync/state-view.ts')
  const { MarkBook } = await import('../../../src/main/sync/marks.ts')
  const raw = await stateOf(size)
  const text = JSON.stringify(raw)
  const load = timed(() => lib.parseSavedState(text))
  const state = load.value
  let id = 0
  const context = { newId: () => `n${id++}`, now: 1_800_000_000_000 }
  /** @type {any} */
  const action = { type: 'tab/update', id: state.tabs[3].id, patch: { title: 'A new title' } }
  const changed = reduce(state, action, context)
  if (changed === state) throw new Error('the action changed nothing: the reducer was not measured')
  const book = new MarkBook('bench')
  book.update(trackedViewOf(state), 1_800_000_000_000)
  const QUERIES = ['r', 're', 'reser', 'meteo', 'git doc', 'zzzzqx']
  const history = state.archive.slice(0, 20).map((a) => ({ url: a.url, title: a.title, visitCount: 1, lastVisitAt: a.archivedAt }))
  const rank = (query) => rankCandidates(query, state, history).map((c) => JSON.stringify(c))
  const first = timed(() => rank('r'))
  const each = QUERIES.map((q) => warm(() => rank(q), 7))
  return {
    metrics: {
      loadAndRepair: load.ms,
      jsonParseOfIt: warm(() => JSON.parse(text)),
      reduce: warm(() => reduce(state, action, context)),
      stringify: warm(() => JSON.stringify(lib.persistableState(state))),
      snapshotClone: warm(() => structuredClone(state)),
      syncPass: warm(() => book.update(trackedViewOf(state), 1_800_000_000_000), 7),
      barFirst: first.ms,
      barKeystroke: each.reduce((a, b) => a + b, 0) / each.length,
      barWorst: Math.max(...each)
    },
    info: { fileKb: Math.round(text.length / 1024), tabs: state.tabs.length, bookmarks: state.bookmarks.length },
    // One variant only: there is no other ranking to compare with, and its entries (some are about the passwords) have no reason to be hashed.
    // The count shows that every sample ranked the same state.
    digest: digest(first.value.length)
  }
}
