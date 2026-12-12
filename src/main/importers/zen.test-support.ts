// Made-up data in the shape of Zen's session file (no real profile is ever read by a test).

/** A mozLz4 file holding `content`, written as one LZ4 sequence of literals (a valid block, only not compressed). */
export function mozLz4(content: string | Buffer): Buffer {
  const data = Buffer.from(content)
  const length = data.length
  const more: number[] = []
  if (length >= 15) {
    let rest = length - 15
    for (; rest >= 255; rest -= 255) more.push(255)
    more.push(rest)
  }
  const size = Buffer.alloc(4)
  size.writeUInt32LE(length)
  return Buffer.concat([Buffer.from('mozLz40\0', 'latin1'), size, Buffer.from([Math.min(length, 15) << 4, ...more]), data])
}

/** A valid mozLz4 file of a few hundred kilobytes at most that unfolds into `prefix`, `count` times the byte `fill`, then `suffix`. */
export function mozLz4Run(prefix: string, fill: string, count: number, suffix: string): Buffer {
  /** A length in the token's four bits, going on in bytes of 255. */
  const length = (n: number): { nibble: number; more: number[] } => {
    if (n < 15) return { nibble: n, more: [] }
    const rest = n - 15
    return { nibble: 15, more: [...Array<number>(Math.floor(rest / 255)).fill(255), rest % 255] }
  }
  const head = Buffer.from(prefix + fill)
  const tail = Buffer.from(suffix)
  const literals = length(head.length)
  // The byte written last, copied from one back: a match is at least 4 bytes long.
  const match = length(count - 1 - 4)
  const closing = length(tail.length)
  const size = Buffer.alloc(4)
  size.writeUInt32LE(Buffer.byteLength(prefix) + count + tail.length)
  return Buffer.concat([
    Buffer.from('mozLz40\0', 'latin1'),
    size,
    Buffer.from([(literals.nibble << 4) | match.nibble, ...literals.more]),
    head,
    Buffer.from([1, 0, ...match.more, closing.nibble << 4, ...closing.more]),
    tail
  ])
}

export const zenTab = (id: string, url: string, extra: Record<string, unknown> = {}) => ({
  zenSyncId: id,
  entries: [{ url, title: `Title of ${id}` }],
  index: 1,
  pinned: true,
  zenWorkspace: '{work}',
  lastAccessed: 1000,
  ...extra
})

export const zenSession = () => ({
  spaces: [
    { uuid: '{work}', name: 'Work', icon: '💼', containerTabId: 0, theme: { type: 'gradient', gradientColors: [{ c: [0, 0, 255] }, { c: [255, 0, 0], isPrimary: true }], opacity: 0.6, texture: 0.25 } },
    { uuid: '{home}', name: 'Home', icon: 'chrome://browser/skin/zen-icons/selectable/star.svg', theme: null }
  ],
  folders: [
    { id: 'f1', name: 'Docs', collapsed: true, parentId: null, workspaceId: '{work}' },
    { id: 'f2', name: 'Nested', parentId: 'f1', workspaceId: '{work}' },
    { id: 's1', name: '', splitViewGroup: true, parentId: 'f2' }
  ],
  groups: [{ id: 'g1', splitView: false }],
  splitViewData: [{ groupId: 's1', tabs: ['split-a', 'split-b'] }],
  tabs: [
    zenTab('essential', 'https://mail.example/inbox', { zenEssential: true, zenWorkspace: undefined, _zenPinnedInitialState: { entry: { url: 'https://mail.example/', title: 'Mail' } } }),
    zenTab('pinned', 'https://pinned.example/now', { _zenPinnedInitialState: { entry: { url: 'https://pinned.example/', title: 'Home page' } } }),
    zenTab('renamed', 'https://renamed.example/', { zenStaticLabel: 'My name', zenWorkspace: '{home}', groupId: 'g1' }),
    zenTab('placeholder', 'about:blank', { zenIsEmpty: true, groupId: 'f1' }),
    zenTab('in-folder', 'https://docs.example/', { groupId: 'f1' }),
    zenTab('split-a', 'https://left.example/', { groupId: 's1' }),
    zenTab('split-b', 'https://right.example/', { groupId: 's1' }),
    zenTab('open', 'https://open.example/', { pinned: false }),
    zenTab('internal', 'about:preferences')
  ]
})
