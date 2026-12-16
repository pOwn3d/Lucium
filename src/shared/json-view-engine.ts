// The JSON viewer (feature `json-viewer`): what a tab shows when it opens a JSON document (an answer of an API, a `.json` file). It runs in an isolated
// world of the page (`JSON_VIEW_WORLD`): it sees the document, the page cannot see it. The document is the one Chromium makes for a text (`jsonDocumentParts`);
// the viewer lays its own tree beside its `<pre>` and hides it (« Brut » shows it again, untouched: saving the page and printing keep the raw text).
// Nothing is navigated, nothing is requested, nothing is kept: the address, the history, `view-source:` and the download stay what they were.
//
// The JSON is hostile text. It is read by the scanner of json-scan.ts, which builds no object from it (so no `__proto__`, no rounding of a number of
// 20 digits): the tree is a set of typed arrays of offsets into the text, and every word the page shows is put with `textContent` / `createTextNode`.
// A text is shown only when it is under the limits of the config (length, depth, values); over them, or when it is not JSON, the raw page stays.
// The tree is virtual: only the rows that are on screen exist, so a million rows cost the arrays and not a million elements.
//
// `jsonViewEngine` is sent as TEXT into the page (its `toString()`, see json-view-script.ts), the scanner and `jsonDocumentParts` next to it and handed in:
// the three must stay self-contained, reading no name of this module at run time (types are erased). The file imports nothing, so the tests run the same source.

type Dom = any

/** The isolated world of the viewer (any number outside the ones Chromium gives extension content scripts, and not one of ours). */
export const JSON_VIEW_WORLD = 4_200_101

/** The name the engine keeps its handle under, in its own world (the page's world has no such name). */
export const JSON_VIEW_STATE = '__luciumJsonView'

/** The limits of the viewer: beyond them the raw page stays. */
export const JSON_VIEW_LIMITS = {
  /** The longest document that is read, in characters (about 32 Mo of text). */
  maxLength: 32 * 1024 * 1024,
  /** The deepest nesting of arrays and objects. */
  maxDepth: 1000,
  /** The most values (objects, arrays, strings, numbers…): about 33 bytes each in the arrays of the tree, so about 100 Mo at the limit. */
  maxValues: 3_000_000
} as const

export interface JsonViewConfig {
  /** The sentences of the interface, in its language (the `json-view.*` keys, without the prefix, with their `{variables}`); a plural is two keys, `name.one` and `name.other`. */
  messages: Record<string, string>
  /** The language of the sentences (the plural rules and the numbers follow it). */
  lang: string
  /** `json`: the server said it is JSON (a text that is not gets an explanation); `maybe`: guessed from the name of the file (a text that is not JSON is left alone). */
  kind: 'json' | 'maybe'
  maxLength: number
  maxDepth: number
  maxValues: number
  /** The levels open when the tree appears (the root is level 0). */
  openLevels: number
  /** What the document is called (the last part of its address), for the label of the tree. */
  name: string
  /** The time of one slice of the reading, in milliseconds: the page answers to the pointer between two. */
  sliceMs: number
  /** The height of a row in pixels; absent: measured from the style sheet. */
  rowHeight?: number
}

/** What the engine says of itself to the main process (which does not trust it: it reads a short, fixed shape). */
export type JsonViewState =
  | { ok: true; values: number }
  | { ok: false; reason: 'not-a-text-document' | 'not-json' | 'too-large' | 'too-deep' | 'too-many-values' | 'syntax' | 'empty' | 'failed' }

export interface JsonViewHandle {
  state: JsonViewState
  /** Takes the viewer off the page and shows the raw text again. */
  stop(): void
}

/**
 * The parts of the document Chromium makes for a text, or null for any other page. The body holds one `<pre>`; for a JSON type, Chromium adds next to it
 * the `<div>` of its « Pretty-print » box (the box itself is in a user agent shadow root). The type of the document is checked too: an HTML page that has
 * this shape is not one.
 */
export function jsonDocumentParts(doc: Dom): { pre: Dom; formatter: Dom | null } | null {
  if (!/^(?:text\/plain|(?:text|application)\/json|[^/]+\/[^/]+\+json)$/.test(doc.contentType)) return null
  const [pre, formatter, ...others] = doc.body ? doc.body.children : []
  if (!pre || pre.localName !== 'pre' || others.length > 0) return null
  if (formatter && !(formatter.localName === 'div' && formatter.className === 'json-formatter-container' && formatter.childElementCount === 0)) return null
  return { pre, formatter: formatter ?? null }
}

export function jsonViewEngine(createJsonScanner: Dom, doc: Dom, config: JsonViewConfig, documentParts: Dom): Promise<JsonViewHandle> {
  const win: Dom = doc.defaultView
  const plural = new Intl.PluralRules(config.lang)
  const numbers = new Intl.NumberFormat(config.lang, { maximumFractionDigits: 1 })
  const msg = (key: string, vars: Record<string, string | number> = {}): string => (config.messages[key] ?? key).replace(/\{(\w+)\}/g, (whole: string, name: string) => (name in vars ? String(vars[name]) : whole))
  const pmsg = (key: string, n: number, vars: Record<string, string | number> = {}): string => msg(`${key}.${plural.select(n) === 'one' ? 'one' : 'other'}`, { count: numbers.format(n), ...vars })
  const size = (chars: number): string => (chars < 1024 ? `${chars} ${msg('unit-b')}` : chars < 1024 * 1024 ? `${numbers.format(chars / 1024)} ${msg('unit-k')}` : `${numbers.format(chars / (1024 * 1024))} ${msg('unit-m')}`)
  const refuse = (reason: Extract<JsonViewState, { ok: false }>['reason']): Promise<JsonViewHandle> => Promise.resolve({ state: { ok: false, reason }, stop() {} })

  // ---- the document: the one Chromium makes for a text ----
  const parts: Dom = documentParts(doc)
  if (!parts) return refuse('not-a-text-document')
  const body: Dom = doc.body
  const { pre, formatter } = parts
  const text: string = pre.textContent || ''
  let first = 0
  while (first < text.length && ' \t\r\n'.includes(text[first]!)) first++
  if (text[first] !== '{' && text[first] !== '[') return refuse('not-json')

  // ---- the page: small helpers that put words with `textContent` and nothing else ----
  const SVG = 'http://www.w3.org/2000/svg'
  const ICONS: Record<string, string> = {
    chevron: 'M6 4l4 4-4 4',
    collapse: 'M4 3.5l4 3.5 4-3.5M4 12.5L8 9l4 3.5',
    expand: 'M4 7l4-3.5L12 7M4 9l4 3.5L12 9',
    search: 'M10.25 10.25L13.5 13.5M7 2.75a4.25 4.25 0 1 0 0 8.5a4.25 4.25 0 0 0 0-8.5z',
    up: 'M4 10l4-4 4 4',
    down: 'M4 6l4 4 4-4',
    copy: 'M10.5 5.5v-1A1.5 1.5 0 0 0 9 3H4.5A1.5 1.5 0 0 0 3 4.5V9a1.5 1.5 0 0 0 1.5 1.5h1M7 5.5h6a0 0 0 0 1 0 0V12a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 12V7A1.5 1.5 0 0 1 7 5.5z',
    path: 'M6.5 3.5l-3 4.5 3 4.5M9.5 3.5l3 4.5-3 4.5',
    check: 'M3.5 8.5l3 3 6-7',
    info: 'M8 7.2v4M8 4.9v.1M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2z',
    warn: 'M8 6v3.5M8 11.7v.1M8 2.5l6 10.5H2z',
    close: 'M4 4l8 8M12 4l-8 8',
    save: 'M8 2.5v7M5 6.5l3 3 3-3M3 12.5h10'
  }
  const icon = (name: string): Dom => {
    const svg = doc.createElementNS(SVG, 'svg')
    svg.setAttribute('viewBox', '0 0 16 16')
    svg.setAttribute('aria-hidden', 'true')
    const path = doc.createElementNS(SVG, 'path')
    path.setAttribute('d', ICONS[name])
    svg.appendChild(path)
    return svg
  }
  const el = (tag: string, className?: string, content?: string): Dom => {
    const node = doc.createElement(tag)
    if (className) node.className = className
    if (content !== undefined) node.textContent = content
    return node
  }
  const button = (className: string, label: string, iconName?: string, shown?: string): Dom => {
    const node = el('button', className)
    node.type = 'button'
    node.setAttribute('aria-label', label)
    node.title = label
    if (iconName) node.appendChild(icon(iconName))
    if (shown !== undefined) node.appendChild(doc.createTextNode(shown))
    return node
  }

  // The band that tells why a page stays raw (or what the page is), above it.
  const band = (tone: 'danger' | 'info', title: string, detail: string, excerpt?: { line: string; mark: number }): Dom => {
    const root = el('div', `jv-band ${tone}`)
    root.setAttribute('role', tone === 'danger' ? 'alert' : 'status')
    root.appendChild(icon(tone === 'danger' ? 'warn' : 'info'))
    const words = el('div')
    words.appendChild(el('b', undefined, title))
    words.appendChild(doc.createTextNode(` ${detail}`))
    if (excerpt) words.appendChild(el('code', 'jv-where', `${excerpt.line}\n${' '.repeat(excerpt.mark)}^`))
    root.appendChild(words)
    const close = button('tk-btn quiet icon', msg('close-band'), 'close')
    close.addEventListener('click', () => root.remove())
    root.appendChild(close)
    body.insertBefore(root, pre)
    // Chromium draws its « Pretty-print » box over the top of the page and leaves room for it above the `<pre>` only: the band starts under it.
    if (formatter) root.style.marginTop = `${formatter.getBoundingClientRect().height}px`
    return root
  }
  const failure = (reason: Extract<JsonViewState, { ok: false }>['reason'], detail?: Dom): Promise<JsonViewHandle> => {
    const added: Dom[] = []
    if (config.kind === 'json' || reason === 'too-large') {
      if (reason === 'too-large') added.push(band('info', msg('big-title'), msg('big-body', { size: size(text.length), max: size(config.maxLength) })))
      else if (reason === 'too-deep') added.push(band('danger', msg('deep-title'), msg('deep-body', { depth: config.maxDepth })))
      else if (reason === 'too-many-values') added.push(band('danger', msg('many-title'), msg('many-body', { max: numbers.format(config.maxValues) })))
      else if (reason === 'syntax' && detail) {
        const at = detail.offset as number
        const lineStart = at <= 0 ? 0 : text.lastIndexOf('\n', at - 1) + 1
        const lineEnd = text.indexOf('\n', at) === -1 ? text.length : text.indexOf('\n', at)
        const begin = Math.max(lineStart, at - 36)
        const finish = Math.min(lineEnd, begin + 72)
        const lead = begin > lineStart ? '…' : ''
        const cause =
          detail.kind === 'trailing-comma' ? msg('cause-comma', { close: detail.close })
          : detail.kind === 'unexpected-end' ? msg('cause-end')
          : detail.kind === 'unterminated-string' ? msg('cause-string')
          : msg('cause-char', { char: detail.char === '\n' ? '↵' : detail.char })
        added.push(band('danger', msg('invalid-title'), msg('invalid-body', { line: detail.line, column: detail.column, cause }), { line: `${lead}${text.slice(begin, finish).replace(/[\r\t]/g, ' ')}${finish < lineEnd ? '…' : ''}`, mark: lead.length + (at - begin) }))
      }
    }
    return Promise.resolve({ state: { ok: false, reason }, stop: () => added.forEach((node) => node.remove()) })
  }

  if (text.length > config.maxLength) return failure('too-large')

  // ---- the reading: the scanner fills the arrays of the tree, a slice of time at a time ----
  // One entry per value, in the order of the text (so a container is followed by what it holds): what it is, how deep, where its parent is, its place
  // among its brothers, how many it holds, the index after what it holds (`skip`), its text, and the text of its key.
  const SCALARS: Record<string, number> = { string: 2, number: 3, true: 4, false: 5, null: 6 }
  let capacity = Math.min(config.maxValues + 1, Math.ceil(text.length / 8) + 16)
  let kind = new Uint8Array(capacity)
  let level = new Uint16Array(capacity)
  let parent = new Int32Array(capacity)
  let ord = new Int32Array(capacity)
  let held = new Int32Array(capacity)
  let skip = new Int32Array(capacity)
  let from = new Int32Array(capacity)
  let to = new Int32Array(capacity)
  let keyFrom = new Int32Array(capacity)
  let keyTo = new Int32Array(capacity)
  let open = new Uint8Array(capacity)
  const grow = (): void => {
    capacity = Math.min(config.maxValues + 1, capacity * 2)
    const again = (old: Dom): Dom => {
      const next = new old.constructor(capacity)
      next.set(old)
      return next
    }
    kind = again(kind)
    level = again(level)
    parent = again(parent)
    ord = again(ord)
    held = again(held)
    skip = again(skip)
    from = again(from)
    to = again(to)
    keyFrom = again(keyFrom)
    keyTo = again(keyTo)
    open = again(open)
  }
  let count = 0
  let pendingKey = -1
  let pendingKeyEnd = -1
  const stack: number[] = []
  const add = (type: number, start: number, end: number): number => {
    if (count === capacity) grow()
    const at = count++
    const up = stack.length > 0 ? stack[stack.length - 1]! : -1
    kind[at] = type
    level[at] = stack.length
    parent[at] = up
    ord[at] = up < 0 ? 0 : held[up]!++
    skip[at] = at + 1
    from[at] = start
    to[at] = end
    keyFrom[at] = pendingKey
    keyTo[at] = pendingKeyEnd
    pendingKey = -1
    return at
  }
  const scanner = createJsonScanner(text, { maxLength: config.maxLength, maxDepth: config.maxDepth, maxValues: config.maxValues }, {
    open: (bracket: string, at: number) => {
      const node = add(bracket === '{' ? 0 : 1, at, at)
      open[node] = stack.length < config.openLevels ? 1 : 0
      stack.push(node)
    },
    close: (_bracket: string, at: number) => {
      const node = stack.pop()!
      to[node] = at + 1
      skip[node] = count
    },
    key: (start: number, end: number) => {
      pendingKey = start
      pendingKeyEnd = end
    },
    scalar: (type: string, start: number, end: number) => void add(SCALARS[type]!, start, end)
  })
  const read = (): Promise<Dom> =>
    new Promise((resolve) => {
      const slice = (): void => {
        const outcome = scanner.step(config.sliceMs)
        if (outcome === null) win.setTimeout(slice, 0)
        else resolve(outcome)
      }
      try {
        slice()
      } catch (error) {
        console.warn('[json-view] the reading failed:', error)
        resolve({ ok: false, reason: 'failed' })
      }
    })

  return read().then((outcome: Dom): Promise<JsonViewHandle> => {
    if (!outcome.ok) return failure(outcome.reason, outcome)
    return Promise.resolve(mount())
  })

  // ---- the viewer ----
  function mount(): JsonViewHandle {
    const root = el('div', 'jv')
    // The rows that are shown: `node * 2` for the line of a value, `node * 2 + 1` for the line that closes an open container.
    let rows = new Int32Array(1024)
    let rowCount = 0
    let query = ''
    let found: number[] = []
    let foundCapped = false
    let at = -1
    let current = 0
    let hovered = -1
    let raw = false
    let lowered: string | null = null
    const live = new Map<number, Dom>()
    let shownFrom = -1
    let shownTo = -2

    const hasNext = (node: number): boolean => parent[node]! >= 0 && ord[node]! < held[parent[node]!]! - 1
    const isContainer = (node: number): boolean => kind[node]! < 2
    const KEY_SHOWN = 400
    const VALUE_SHOWN = 300

    const rebuild = (): void => {
      let n = 0
      const push = (code: number): void => {
        if (n === rows.length) {
          const next = new Int32Array(rows.length * 2)
          next.set(rows)
          rows = next
        }
        rows[n++] = code
      }
      const closing: number[] = []
      let node = 0
      while (node < count) {
        while (closing.length > 0 && skip[closing[closing.length - 1]!] === node) push(closing.pop()! * 2 + 1)
        push(node * 2)
        if (isContainer(node) && open[node] && held[node]! > 0) {
          closing.push(node)
          node++
        } else node = skip[node]!
      }
      while (closing.length > 0) push(closing.pop()! * 2 + 1)
      rowCount = n
    }

    // ---- the page of the viewer ----
    const bar = el('div', 'jv-bar')
    const modes = el('div', 'jv-seg')
    modes.setAttribute('role', 'radiogroup')
    modes.setAttribute('aria-label', msg('display'))
    const formatted = el('button', 'tk-chip', msg('formatted'))
    const rawButton = el('button', 'tk-chip', msg('raw'))
    for (const node of [formatted, rawButton]) {
      node.type = 'button'
      node.setAttribute('role', 'radio')
      modes.appendChild(node)
    }
    const foldButtons = el('div', 'jv-grp')
    const collapseAll = button('tk-btn', msg('collapse-all'), 'collapse', msg('collapse-all'))
    const expandAll = button('tk-btn', msg('expand-all'), 'expand', msg('expand-all'))
    collapseAll.removeAttribute('title')
    expandAll.removeAttribute('title')
    foldButtons.append(collapseAll, expandAll)
    const find = el('div', 'jv-find')
    find.setAttribute('role', 'search')
    const field = el('div', 'tk-search')
    field.appendChild(icon('search'))
    const input = el('input', 'tk-field')
    input.type = 'search'
    input.setAttribute('aria-label', msg('search-label'))
    input.placeholder = msg('search-placeholder')
    input.spellcheck = false
    input.autocomplete = 'off'
    field.appendChild(input)
    const counter = el('span', 'jv-count', '')
    counter.setAttribute('aria-live', 'polite')
    const previous = button('tk-btn quiet icon', msg('prev'), 'up')
    const next = button('tk-btn quiet icon', msg('next'), 'down')
    find.append(field, counter, previous, next)
    const copyAll = button('tk-btn jv-copyall', msg('copy-all'), 'copy', msg('copy-all'))
    copyAll.removeAttribute('title')
    const save = button('tk-btn jv-save', msg('save'), 'save', msg('save'))
    save.removeAttribute('title')
    bar.append(modes, foldButtons, find, copyAll, save)

    const noResult = el('p', 'jv-nores')
    noResult.hidden = true
    noResult.setAttribute('role', 'status')
    const tree = el('div', 'jv-tree')
    tree.setAttribute('role', 'tree')
    tree.setAttribute('aria-label', config.name || msg('tree-label'))
    tree.tabIndex = 0
    const foot = el('div', 'jv-foot')
    const where = el('span', 'jv-fp')
    const done = el('span', 'jv-ok')
    done.setAttribute('role', 'status')
    const stats = el('span', 'jv-fr')
    foot.append(where, done, stats)
    root.append(bar, noResult, tree, foot)

    // The text of Chromium and its « Pretty-print » box are one thing: shown or hidden together. The box rewrites the `<pre>` only; the tree keeps `text`.
    const showText = (shown: boolean): void => {
      for (const node of [pre, formatter]) if (node) node.style.display = shown ? '' : 'none'
    }
    body.classList.add('jv-page')
    showText(false)
    // Before the text, not after it: in « Brut » the bar must be reached without going down a long answer.
    body.insertBefore(root, pre)

    // The height of a row: the one of the style sheet (`--target`), found by a row that is not shown.
    const measured = (): number => {
      if (config.rowHeight) return config.rowHeight
      const probe = el('div', 'r')
      probe.style.visibility = 'hidden'
      tree.appendChild(probe)
      const height = probe.getBoundingClientRect().height
      probe.remove()
      return height > 0 ? height : 28
    }
    const rowHeight = measured()

    // ---- the text of a value and of its path ----
    const decoded = (token: string): string => {
      try {
        return JSON.parse(token) as string
      } catch (error) {
        console.warn('[json-view] a string could not be decoded, it is copied as written:', error)
        return token
      }
    }
    const pathOf = (node: number): string => {
      const parts: string[] = []
      for (let at = node; at >= 0; at = parent[at]!) {
        if (parent[at]! < 0) break
        if (keyFrom[at]! >= 0) {
          const key = decoded(text.slice(keyFrom[at]!, keyTo[at]!))
          parts.push(/^[A-Za-z_$][\w$]*$/.test(key) ? `.${key}` : `[${JSON.stringify(key)}]`)
        } else parts.push(`[${ord[at]}]`)
      }
      return `$${parts.reverse().join('')}`
    }
    const valueOf = (node: number): string => (kind[node] === 2 ? decoded(text.slice(from[node]!, to[node]!)) : text.slice(from[node]!, to[node]!))
    const typeName = (node: number): string => msg(['type-object', 'type-array', 'type-string', 'type-number', 'type-boolean', 'type-boolean', 'type-null'][kind[node]!]!)
    const countOf = (node: number): string => (kind[node] === 0 ? pmsg('keys', held[node]!) : pmsg('items', held[node]!))

    // ---- what is shown of a row ----
    const matchSet = new Set<number>()
    const put = (parentNode: Dom, shown: string): void => {
      if (query === '') return void parentNode.appendChild(doc.createTextNode(shown))
      const lower = shown.toLowerCase()
      const needle = query.toLowerCase()
      let from0 = 0
      for (let hit = lower.indexOf(needle); hit !== -1; hit = lower.indexOf(needle, from0)) {
        if (hit > from0) parentNode.appendChild(doc.createTextNode(shown.slice(from0, hit)))
        parentNode.appendChild(el('mark', undefined, shown.slice(hit, hit + needle.length)))
        from0 = hit + needle.length
      }
      if (from0 < shown.length) parentNode.appendChild(doc.createTextNode(shown.slice(from0)))
    }
    const shorten = (start: number, end: number, limit: number): string => (end - start > limit ? `${text.slice(start, start + limit)}…` : text.slice(start, end))

    const makeRow = (index: number): Dom => {
      const code = rows[index]!
      const node = code >> 1
      const closing = (code & 1) === 1
      const row = el('div', 'r')
      row.id = `jv-r-${index}`
      row.setAttribute('role', 'treeitem')
      row.setAttribute('aria-level', String(level[node]! + 1))
      row.setAttribute('aria-selected', String(index === current))
      row.dataset.row = String(index)
      row.style.setProperty('--tree-depth', String(Math.min(level[node]!, 60)))
      row.style.top = `${index * rowHeight}px`
      if (index === current) row.classList.add('foc', 'sel')
      if (index === hovered) row.classList.add('hov')
      const up = parent[node]!
      if (up >= 0) {
        row.setAttribute('aria-setsize', String(held[up]))
        row.setAttribute('aria-posinset', String(ord[node]! + 1))
      }
      if (closing) {
        row.classList.add('end')
        const gap = el('span', 'tg')
        row.append(gap, el('span', 'p', `${kind[node] === 0 ? '}' : ']'}${hasNext(node) ? ',' : ''}`))
        return row
      }
      const expandable = isContainer(node) && held[node]! > 0
      const toggle = el('span', 'tg')
      if (expandable) {
        toggle.dataset.toggle = String(index)
        toggle.appendChild(icon('chevron'))
        if (open[node]) toggle.classList.add('open')
        row.setAttribute('aria-expanded', String(open[node] === 1))
      }
      row.appendChild(toggle)
      if (keyFrom[node]! >= 0) {
        const key = el('span', 'k')
        put(key, shorten(keyFrom[node]!, keyTo[node]!, KEY_SHOWN))
        row.append(key, el('span', 'p', ': '))
      }
      if (isContainer(node)) {
        const opening = kind[node] === 0 ? '{' : '['
        const closeWith = kind[node] === 0 ? '}' : ']'
        if (held[node] === 0) row.appendChild(el('span', 'p', `${opening}${closeWith}${hasNext(node) ? ',' : ''}`))
        else if (open[node]) {
          row.appendChild(el('span', 'p', opening))
          row.appendChild(el('span', 'cnt', countOf(node)))
        } else {
          row.appendChild(el('span', 'p', `${opening} … ${closeWith}${hasNext(node) ? ',' : ''}`))
          row.appendChild(el('span', 'cnt', countOf(node)))
        }
      } else {
        const value = el('span', ['s', 'n', 'b', 'b', 'z'][kind[node]! - 2]!)
        put(value, shorten(from[node]!, to[node]!, VALUE_SHOWN))
        row.appendChild(value)
        if (hasNext(node)) row.appendChild(el('span', 'p', ','))
      }
      const actions = el('span', 'acts')
      const copyValue = button('tk-btn quiet icon', msg('copy-value'), 'copy')
      copyValue.dataset.copy = 'value'
      const copyPath = button('tk-btn quiet icon', msg('copy-path'), 'path')
      copyPath.dataset.copy = 'path'
      actions.append(copyValue, copyPath)
      row.appendChild(actions)
      return row
    }

    const range = (): [number, number] => {
      const top = tree.getBoundingClientRect().top + (win.scrollY || 0)
      const view = (win.scrollY || 0) - top
      const height = win.innerHeight || 800
      const margin = 8
      return [Math.max(0, Math.floor(view / rowHeight) - margin), Math.min(rowCount - 1, Math.ceil((view + height) / rowHeight) + margin)]
    }
    const paint = (force: boolean): void => {
      const [a, b] = range()
      if (!force && a === shownFrom && b === shownTo) return
      shownFrom = a
      shownTo = b
      if (force) {
        for (const node of live.values()) node.remove()
        live.clear()
      }
      for (const [index, node] of live) {
        if (index < a || index > b) {
          node.remove()
          live.delete(index)
        }
      }
      // From the last row to the first: each new row goes before the one that follows it, which is already there (or nothing follows it yet).
      for (let index = b; index >= a; index--) {
        if (live.has(index)) continue
        const row = makeRow(index)
        live.set(index, row)
        tree.insertBefore(row, live.get(index + 1) ?? null)
      }
    }
    const rowOf = (node: number): number => {
      let low = 0
      let high = rowCount - 1
      while (low <= high) {
        const middle = (low + high) >> 1
        const value = rows[middle]!
        if (value === node * 2) return middle
        if (value < node * 2) low = middle + 1
        else high = middle - 1
      }
      return Math.max(0, Math.min(rowCount - 1, low))
    }

    // ---- the footer ----
    const refreshFoot = (): void => {
      const row = hovered >= 0 ? hovered : current
      const node = rows[row]! >> 1
      where.textContent = ''
      where.appendChild(doc.createTextNode(`${msg('path')} `))
      where.appendChild(el('code', undefined, pathOf(node)))
      where.appendChild(doc.createTextNode(` · ${typeName(node)}${isContainer(node) ? ` · ${countOf(node)}` : ''}`))
      stats.textContent = raw ? msg('raw-note', { lines: pmsg('lines', lineTotal()), size: size(text.length) }) : `${pmsg('lines', rowCount)} · ${size(text.length)}`
    }
    let lines = -1
    const lineTotal = (): number => {
      if (lines < 0) {
        lines = 1
        for (let hit = text.indexOf('\n'); hit !== -1; hit = text.indexOf('\n', hit + 1)) lines++
      }
      return lines
    }
    let notice: number | undefined
    const say = (words: string, bad = false): void => {
      done.textContent = ''
      done.classList.toggle('bad', bad)
      done.appendChild(icon(bad ? 'warn' : 'check'))
      done.appendChild(doc.createTextNode(words))
      win.clearTimeout(notice)
      notice = win.setTimeout(() => (done.textContent = ''), 2500)
    }

    // ---- the state of the tree ----
    const repaint = (): void => {
      paint(true)
      tree.style.height = `${rowCount * rowHeight}px`
      tree.setAttribute('aria-activedescendant', `jv-r-${current}`)
      refreshFoot()
    }
    const reveal = (index: number): void => {
      const top = tree.getBoundingClientRect().top + (win.scrollY || 0) + index * rowHeight
      const covered = bar.offsetHeight || 0
      const room = foot.offsetHeight || 0
      const scrolled = win.scrollY || 0
      const height = win.innerHeight || 800
      if (top < scrolled + covered) win.scrollTo(0, Math.max(0, top - covered))
      else if (top + rowHeight > scrolled + height - room) win.scrollTo(0, top + rowHeight - height + room)
      paint(false)
    }
    const setOpen = (node: number, value: boolean): void => {
      if (!isContainer(node) || held[node] === 0 || (open[node] === 1) === value) return
      open[node] = value ? 1 : 0
      const keep = rows[current]! >> 1
      rebuild()
      // The row that was current may have been inside what closed: the container is current then.
      current = rowOf(keep > node && keep < skip[node]! ? node : keep)
      repaint()
    }
    const setAll = (value: boolean): void => {
      for (let node = 0; node < count; node++) if (isContainer(node)) open[node] = value || node === 0 ? 1 : 0
      const keep = rows[current]! >> 1
      rebuild()
      current = rowOf(keep)
      repaint()
      reveal(current)
    }
    const move = (to0: number): void => {
      current = Math.max(0, Math.min(rowCount - 1, to0))
      repaint()
      reveal(current)
    }

    // ---- the search ----
    const closeSearch = (): void => {
      found = []
      matchSet.clear()
      at = -1
      noResult.hidden = true
      input.removeAttribute('aria-invalid')
      counter.textContent = ''
    }
    const search = (): void => {
      query = input.value
      closeSearch()
      if (query === '') {
        repaint()
        return
      }
      if (lowered === null) lowered = text.toLowerCase()
      const needle = query.toLowerCase()
      // The matches are looked for in the text and traced back to the value (or the key) that holds them: the starts of the values grow with their number.
      const startOf = (node: number): number => (keyFrom[node]! >= 0 ? keyFrom[node]! : from[node]!)
      const seen = new Set<number>()
      foundCapped = false
      for (let hit = lowered.indexOf(needle); hit !== -1; hit = lowered.indexOf(needle, hit + 1)) {
        let low = 0
        let high = count - 1
        while (low < high) {
          const middle = (low + high + 1) >> 1
          if (startOf(middle) <= hit) low = middle
          else high = middle - 1
        }
        const inKey = keyFrom[low]! >= 0 && hit >= keyFrom[low]! && hit < keyTo[low]!
        const inValue = kind[low]! >= 2 && hit >= from[low]! && hit < to[low]!
        if ((inKey || inValue) && !seen.has(low)) {
          seen.add(low)
          found.push(low)
          if (found.length >= 5000) {
            foundCapped = true
            break
          }
        }
      }
      for (const node of found) {
        matchSet.add(node)
        for (let up = parent[node]!; up >= 0; up = parent[up]!) open[up] = 1
      }
      rebuild()
      if (found.length === 0) {
        input.setAttribute('aria-invalid', 'true')
        noResult.textContent = msg('no-results', { query })
        noResult.prepend(icon('info'))
        noResult.hidden = false
        counter.textContent = '0 / 0'
        repaint()
        return
      }
      at = 0
      showMatch()
    }
    const showMatch = (): void => {
      counter.textContent = `${at + 1} / ${numbers.format(found.length)}${foundCapped ? '+' : ''}`
      current = rowOf(found[at]!)
      repaint()
      reveal(current)
      const mark = live.get(current)?.querySelector('mark')
      if (mark) mark.classList.add('cur')
      say(pmsg('results', found.length) + (foundCapped ? '+' : ''))
    }
    const stepMatch = (delta: number): void => {
      if (found.length === 0) return
      at = (at + delta + found.length) % found.length
      showMatch()
    }
    let typing: number | undefined
    input.addEventListener('input', () => {
      win.clearTimeout(typing)
      typing = win.setTimeout(search, 150)
    })
    input.addEventListener('keydown', (event: Dom) => {
      if (event.key === 'Enter') {
        event.preventDefault()
        if (input.value !== query) {
          win.clearTimeout(typing)
          search()
        } else stepMatch(event.shiftKey ? -1 : 1)
      } else if (event.key === 'Escape') {
        input.value = ''
        search()
        tree.focus()
      }
    })
    previous.addEventListener('click', () => stepMatch(-1))
    next.addEventListener('click', () => stepMatch(1))

    // ---- the copies: a click is the gesture the page needs ----
    const copy = (words: string, thanks: string): void => {
      const fallback = (): void => {
        try {
          const area = el('textarea')
          area.value = words
          area.setAttribute('readonly', '')
          area.style.position = 'fixed'
          area.style.opacity = '0'
          body.appendChild(area)
          area.select()
          const ok = doc.execCommand('copy')
          area.remove()
          say(ok ? thanks : msg('copy-failed'), !ok)
        } catch (error) {
          console.warn('[json-view] the copy failed:', error)
          say(msg('copy-failed'), true)
        }
      }
      if (win.navigator.clipboard && win.isSecureContext) void win.navigator.clipboard.writeText(words).then(() => say(thanks), fallback)
      else fallback()
    }

    // ---- the pointer and the keyboard ----
    tree.addEventListener('click', (event: Dom) => {
      const target = event.target as Dom
      const row = target.closest ? target.closest('.r') : null
      if (!row) return
      const index = Number(row.dataset.row)
      const node = rows[index]! >> 1
      const act = target.closest('[data-copy]')
      if (act) {
        if (act.dataset.copy === 'path') copy(pathOf(node), msg('copied-path'))
        else copy(valueOf(node), msg('copied-value'))
        return
      }
      if (target.closest('.tg') && (rows[index]! & 1) === 0) {
        current = index
        setOpen(node, !open[node])
        return
      }
      current = index
      repaint()
      tree.focus()
    })
    tree.addEventListener('pointerover', (event: Dom) => {
      const row = event.target.closest ? event.target.closest('.r') : null
      const index = row ? Number(row.dataset.row) : -1
      if (index === hovered) return
      const before = live.get(hovered)
      if (before) before.classList.remove('hov')
      hovered = index
      if (row) row.classList.add('hov')
      refreshFoot()
    })
    tree.addEventListener('pointerleave', () => {
      const before = live.get(hovered)
      if (before) before.classList.remove('hov')
      hovered = -1
      refreshFoot()
    })
    tree.addEventListener('keydown', (event: Dom) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return
      const code = rows[current]!
      const node = code >> 1
      const closing = (code & 1) === 1
      const page = Math.max(1, Math.floor((win.innerHeight || 800) / rowHeight) - 2)
      switch (event.key) {
        case 'ArrowDown': move(current + 1); break
        case 'ArrowUp': move(current - 1); break
        case 'PageDown': move(current + page); break
        case 'PageUp': move(current - page); break
        case 'Home': move(0); break
        case 'End': move(rowCount - 1); break
        case 'ArrowRight':
          if (!closing && isContainer(node) && held[node]! > 0) {
            if (!open[node]) setOpen(node, true)
            else move(current + 1)
          }
          break
        case 'ArrowLeft':
          if (!closing && isContainer(node) && open[node] && held[node]! > 0) setOpen(node, false)
          else if (closing) move(rowOf(node))
          else if (parent[node]! >= 0) move(rowOf(parent[node]!))
          break
        case 'Enter':
        case ' ':
          if (!closing && isContainer(node)) setOpen(node, !open[node])
          break
        // `c` and `p` copy the value and the path of the row, as the two buttons of the row do (a closing bracket has none of its own).
        case 'c':
          if (!closing) copy(valueOf(node), msg('copied-value'))
          break
        case 'p':
          if (!closing) copy(pathOf(node), msg('copied-path'))
          break
        default: return
      }
      event.preventDefault()
    })
    const slash = (event: Dom): void => {
      if (event.key === '/' && !event.altKey && !event.ctrlKey && !event.metaKey && event.target !== input && !raw) {
        event.preventDefault()
        input.focus()
      }
    }
    doc.addEventListener('keydown', slash)
    const scrolled = (): void => paint(false)
    win.addEventListener('scroll', scrolled, { passive: true })
    win.addEventListener('resize', scrolled, { passive: true })
    collapseAll.addEventListener('click', () => setAll(false))
    expandAll.addEventListener('click', () => setAll(true))
    copyAll.addEventListener('click', () => copy(text, msg('copied-all')))
    // Board B12: the text as it was received, saved as a download of the browser (its folder, or its question, are the person's own settings).
    save.addEventListener('click', () => {
      const address = win.URL.createObjectURL(new win.Blob([text], { type: 'application/json' }))
      const link = el('a')
      link.href = address
      link.download = /\.json$/i.test(config.name) ? config.name : `${config.name || 'document'}.json`
      link.click()
      // Left alive a while: the download reads the address after the click.
      win.setTimeout(() => win.URL.revokeObjectURL(address), 60_000)
    })

    const showMode = (rawMode: boolean): void => {
      raw = rawMode
      formatted.setAttribute('aria-checked', String(!raw))
      rawButton.setAttribute('aria-checked', String(raw))
      formatted.tabIndex = raw ? -1 : 0
      rawButton.tabIndex = raw ? 0 : -1
      for (const node of [collapseAll, expandAll, input, previous, next]) {
        if (raw) node.setAttribute('aria-disabled', 'true')
        else node.removeAttribute('aria-disabled')
      }
      input.disabled = raw
      tree.hidden = raw
      noResult.hidden = raw || found.length > 0 || query === ''
      showText(raw)
      root.classList.toggle('jv-raw', raw)
      // Chromium's box is fixed at the top of the window: in « Brut » the bar starts and sticks under it.
      const under = raw && formatter ? `${formatter.getBoundingClientRect().height}px` : ''
      bar.style.top = under
      bar.style.marginTop = under
      if (!raw) paint(true)
      refreshFoot()
    }
    for (const [node, value] of [[formatted, false], [rawButton, true]] as const) node.addEventListener('click', () => showMode(value))
    // A click on a disabled-looking button does nothing: the buttons stay in the tab order (aria-disabled), as the mockup says.
    for (const node of [collapseAll, expandAll]) node.addEventListener('click', (event: Dom) => raw && event.stopImmediatePropagation(), true)

    rebuild()
    showMode(false)
    repaint()
    tree.focus({ preventScroll: true })

    const stop = (): void => {
      doc.removeEventListener('keydown', slash)
      win.removeEventListener('scroll', scrolled)
      win.removeEventListener('resize', scrolled)
      win.clearTimeout(typing)
      win.clearTimeout(notice)
      root.remove()
      body.classList.remove('jv-page')
      showText(true)
    }
    return { state: { ok: true, values: count }, stop }
  }
}
